"""讓神經網路自己玩橫向跳躍遊戲，從得失分學什麼時候跳（深度 Q 學習，Deep Q-Learning）。

比較兩組：甲讀 4 個數字，乙多讀一個「還剩幾幀會撞到」。兩組的網路大小、玩的關卡、
訓練步數都相同，只差第 5 格輸入填 0 還是填剩幾幀。每組各用 20 個亂數種子重新訓練。
同一個實驗用三種「亂選的降法」各做一次，確認結論不是某一種降法造成的。

另外兩個實驗各只多改一個地方：
- memory：最多記住幾筆經驗（1,000、5,000，原本是 50,000）。
- speed：訓練和挑網路時，遊戲最快只加到每幀 12 像素；最後拿到正常的遊戲（最快 20）考試。
- speed_more：speed 用種子 1 到 20 跑完後，兩組差距不夠明確，所以換一批沒用過的種子（21 到 120）再做一次確認。

用法：python train.py main | memory | speed | speed_more（可以一次寫好幾個，不寫就是 main）
"""
import copy
import json
import random
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy
import torch
from torch import nn

from game import CLEAR_FRAMES, MAX_SPEED, create_game, score
from main import TEST_LEVELS, VALIDATION_LEVELS
from network import FAR, FAR_FRAMES, GROUPS, TALLEST, WIDEST, act, observe, summary

SEEDS = tuple(range(1, 21))
KEEP_LAYERS = 5      # 只有「慢慢降」的種子 1 到 5 把權重存進檔案，之後重播用。全部都存檔案會太大
HIDDEN = 32          # 兩層隱藏層各 32 顆 ReLU
DISCOUNT = 0.99      # 每過一幀，之後的得失分打 0.99 折
STEP_SIZE = 0.001    # Adam 的步長
MEMORY = 50000       # 最多記住最近 5 萬筆經驗
BATCH = 64           # 每次調整網路，從記住的經驗裡抽 64 筆一起看
WARMUP = 1000        # 先存夠 1000 筆經驗才開始調整
LEARN_EVERY = 4      # 每做 4 次決定調整一次網路
SYNC_EVERY = 500     # 每調整 500 次，把「算目標用的網路」更新成現在的網路
EXPLORE_START = 0.1  # 一開始有 10% 的決定是亂選的
EXPLORE_END = 0.01   # 之後降到 1%
# 亂選的比例玩到第幾幀時降完。slow 慢慢降（第 15 萬幀），fast 很快降（第 5 萬幀），none 從頭到尾都是 1%
SCHEDULES = {"slow": 150000, "fast": 50000, "none": 0}
TOTAL_FRAMES = 400000    # 每次訓練總共玩 40 萬幀
CHECK_EVERY = 10000      # 每玩 1 萬幀停下來，在驗證關卡測一次
GOAL = 18                # 驗證關卡 20 關過 18 關算「學會了」
TRAIN_LEVEL = 100000     # 訓練關卡從第 10 萬關開始編號，不會和驗證、測試關卡重疊
MEMORY_SIZES = (1000, 5000)   # 實驗 memory 多試的兩種大小
SLOW_CAP = 12                 # 實驗 speed 訓練時最快的速度
MORE_SEEDS = tuple(range(21, 121))   # 實驗 speed_more 用的 100 個新種子
NOTES = Path(__file__).resolve().parents[2] / "notes" / "19_stanford"
OUTPUT = NOTES / "network.json"

# PyTorch 預設用 32-bit 的小數。改成 64-bit，匯出的權重拿到 JS 算才會得到同樣的數字。
torch.set_default_dtype(torch.float64)


def create_network() -> nn.Sequential:
    """輸入 5 個數字，輸出「繼續跑」和「跳」各值幾分"""
    return nn.Sequential(nn.Linear(5, HIDDEN), nn.ReLU(), nn.Linear(HIDDEN, HIDDEN), nn.ReLU(), nn.Linear(HIDDEN, 2))


def export(network: nn.Sequential) -> list[dict]:
    """把網路的權重換成一般的數字清單，才能存成 JSON、交給 forward 和 JS 用"""
    return [{"weights": layer.weight.tolist(), "biases": layer.bias.tolist()}
            for layer in network if isinstance(layer, nn.Linear)]


def quick_exam(layers: list[dict], with_frames: bool, max_speed: float = MAX_SPEED) -> tuple[int, float]:
    """在驗證關卡玩 20 關，回傳 (過關幾關, 平均分)。

    和 network.summary 算的是同一件事，只是改用 NumPy 一次算一整層，快很多。
    訓練中途每 1 萬幀考一次，用這個快的；最後留下來的那一版才用 network.summary 重算。
    """
    arrays = [(numpy.array(layer["weights"]), numpy.array(layer["biases"])) for layer in layers]
    cleared, total = 0, 0
    for level in VALIDATION_LEVELS:
        game = create_game(level, max_speed)
        while not game.over:
            values = numpy.array(observe(game, with_frames))
            for index, (weights, biases) in enumerate(arrays):
                values = weights @ values + biases
                if index < len(arrays) - 1:
                    values = numpy.maximum(values, 0)
            act(game, 1 if values[1] > values[0] else 0)
        cleared += game.cleared
        total += score(game)
    return cleared, total / len(VALIDATION_LEVELS)


def train(group: str, seed: int, schedule: str = "slow", memory_size: int = MEMORY, max_speed: float = MAX_SPEED,
          total_frames: int = TOTAL_FRAMES) -> dict:
    """訓練一次。回傳學習曲線、驗證成績最好的那一版網路，和它在測試關卡的成績。

    memory_size 是最多記住幾筆經驗。max_speed 是訓練和考試時遊戲最快加到多少。
    """
    with_frames = GROUPS[group]
    explore_frames = SCHEDULES[schedule]
    rng = random.Random(seed)
    torch.manual_seed(seed)
    torch.set_num_threads(1)
    network = create_network()
    target_network = copy.deepcopy(network)     # 算目標用的網路，隔一陣子才跟上，目標才不會一直晃
    optimizer = torch.optim.Adam(network.parameters(), lr=STEP_SIZE)
    memory = []          # 每筆經驗：(看到的 5 個數字, 做的決定, 得失分, 過了幾幀, 之後看到的 5 個數字, 是否撞上)
    cursor = 0           # 記憶滿了以後，新的經驗從最舊的那一筆開始蓋掉
    frames = decisions = updates = episode = 0
    curve, best = [], None

    while frames < total_frames:
        episode += 1
        game = create_game(TRAIN_LEVEL + seed * 100000 + episode, max_speed)
        state = observe(game, with_frames)
        while not game.over:
            # 亂選的比例從 10% 降到 1%
            if frames >= explore_frames:
                explore = EXPLORE_END
            else:
                explore = EXPLORE_START - (EXPLORE_START - EXPLORE_END) * frames / explore_frames
            if rng.random() < explore:
                action = rng.randrange(2)
            else:
                with torch.no_grad():
                    action = int(network(torch.tensor(state)).argmax())
            reward, elapsed, crashed = act(game, action)
            following = observe(game, with_frames)
            experience = (state, action, reward, elapsed, following, crashed)
            if len(memory) < memory_size:
                memory.append(experience)
            else:
                memory[cursor] = experience
                cursor = (cursor + 1) % memory_size
            state = following
            decisions += 1

            if len(memory) >= WARMUP and decisions % LEARN_EVERY == 0:
                batch = rng.sample(memory, BATCH)
                states = torch.tensor([row[0] for row in batch])
                actions = torch.tensor([row[1] for row in batch])
                rewards = torch.tensor([float(row[2]) for row in batch])
                discounts = torch.tensor([DISCOUNT ** row[3] for row in batch])
                followings = torch.tensor([row[4] for row in batch])
                alive = torch.tensor([0.0 if row[5] else 1.0 for row in batch])
                with torch.no_grad():
                    # 目標 = 這一步的得失分 + 打折後「下一個狀態最好的動作值幾分」。撞上就沒有下一步
                    targets = rewards + alive * discounts * target_network(followings).max(dim=1).values
                estimates = network(states).gather(1, actions.unsqueeze(1)).squeeze(1)
                loss = nn.functional.smooth_l1_loss(estimates, targets)
                optimizer.zero_grad()
                loss.backward()
                optimizer.step()
                updates += 1
                if updates % SYNC_EVERY == 0:
                    target_network.load_state_dict(network.state_dict())

            previous = frames
            frames += elapsed
            # 每跨過 1 萬幀就在驗證關卡測一次
            if frames // CHECK_EVERY > previous // CHECK_EVERY:
                layers = export(network)
                cleared, average = quick_exam(layers, with_frames, max_speed)
                point = {"frames": frames // CHECK_EVERY * CHECK_EVERY, "cleared": cleared, "average": average}
                curve.append(point)
                if best is None or (point["cleared"], point["average"]) > (best["cleared"], best["average"]):
                    best = {**point, "layers": layers}
            if frames >= total_frames: break

    assert best is not None   # 訓練一定超過 1 萬幀，至少測過一次
    reached = next((point["frames"] for point in curve if point["cleared"] >= GOAL), None)
    return {
        "schedule": schedule, "group": group, "seed": seed, "episodes": episode, "curve": curve,
        "reached": reached,     # 第一次在驗證關卡過 18 關時，已經玩了幾幀。一直沒達到就是 None
        "best": {"frames": best["frames"], "cleared": best["cleared"], "average": best["average"]},
        "layers": best["layers"] if schedule == "slow" and seed <= KEEP_LAYERS else None,
        "test": summary(best["layers"], TEST_LEVELS, with_frames, max_speed),
        # 只有訓練時把速度調慢的實驗需要：同一版網路拿到正常的遊戲（最快 20）玩測試關卡
        "test_full": summary(best["layers"], TEST_LEVELS, with_frames) if max_speed < MAX_SPEED else None,
    }


def run(job: tuple[str, int, str]) -> dict:
    result = train(*job)
    del result["test_full"]     # 主實驗用正常的遊戲訓練，沒有這一項
    return result


def jobs() -> list[tuple[str, int, str]]:
    return [(group, seed, schedule) for schedule in SCHEDULES for group in GROUPS for seed in SEEDS]


def run_memory(job: tuple[str, int, int]) -> dict:
    group, seed, memory_size = job
    result = train(group, seed, memory_size=memory_size)
    del result["test_full"]
    return {**result, "memory": memory_size, "layers": None}


def memory_jobs() -> list[tuple[str, int, int]]:
    return [(group, seed, size) for size in MEMORY_SIZES for group in GROUPS for seed in SEEDS]


def run_speed(job: tuple[str, int]) -> dict:
    group, seed = job
    return {**train(group, seed, max_speed=SLOW_CAP), "layers": None}


def speed_jobs(seeds: tuple[int, ...] = SEEDS) -> list[tuple[str, int]]:
    return [(group, seed) for group in GROUPS for seed in seeds]


def save(path: Path, runs: list[dict], extra: dict) -> None:
    result = {
        "validation_levels": list(VALIDATION_LEVELS), "test_levels": list(TEST_LEVELS),
        "seeds": sorted({run["seed"] for run in runs}), **extra, "total_frames": TOTAL_FRAMES, "check_every": CHECK_EVERY, "goal": GOAL,
        "clear_frames": CLEAR_FRAMES, "runs": runs,
    }
    path.write_text(json.dumps(result, ensure_ascii=False, separators=(",", ":")) + "\n")
    print(f"結果已寫到 {path}")


if __name__ == "__main__":
    names = sys.argv[1:] or ["main"]
    with ProcessPoolExecutor(max_workers=16) as pool:
        if "main" in names:
            runs = list(pool.map(run, jobs()))
            save(OUTPUT, runs, {"schedules": SCHEDULES, "inputs": {
                "far": FAR, "tallest": TALLEST, "widest": WIDEST, "far_frames": FAR_FRAMES, "max_speed": MAX_SPEED}})
        if "memory" in names:
            save(NOTES / "network_memory.json", list(pool.map(run_memory, memory_jobs())),
                 {"memory_sizes": list(MEMORY_SIZES), "default_memory": MEMORY})
        if "speed" in names:
            save(NOTES / "network_speed.json", list(pool.map(run_speed, speed_jobs())), {"slow_cap": SLOW_CAP})
        if "speed_more" in names:
            # 100 個種子的學習曲線很佔空間，這裡用不到，只留成績
            runs = [{key: value for key, value in item.items() if key != "curve"}
                    for item in pool.map(run_speed, speed_jobs(MORE_SEEDS))]
            save(NOTES / "network_speed_more.json", runs, {"slow_cap": SLOW_CAP})
