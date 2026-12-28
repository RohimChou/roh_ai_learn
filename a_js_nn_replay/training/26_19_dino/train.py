"""讓神經網路自己玩跑酷遊戲，從得失分學什麼時候跳（深度 Q 學習，Deep Q-Learning）。

比較兩組：甲讀 4 個數字，乙多讀一個「還剩幾幀會撞到」。兩組的網路大小、玩的關卡、
訓練步數都相同，只差第 5 格輸入填 0 還是填剩幾幀。每組各用 5 個亂數種子重新訓練。
"""
import copy
import json
import random
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import torch
from torch import nn

from game import CLEAR_FRAMES, MAX_SPEED, create_game
from main import TEST_LEVELS, VALIDATION_LEVELS
from network import FAR, FAR_FRAMES, GROUPS, TALLEST, WIDEST, act, observe, summary

SEEDS = (1, 2, 3, 4, 5)
HIDDEN = 32          # 兩層隱藏層各 32 顆 ReLU
DISCOUNT = 0.99      # 每過一幀，之後的得失分打 0.99 折
STEP_SIZE = 0.001    # Adam 的步長
MEMORY = 50000       # 最多記住最近 5 萬筆經驗
BATCH = 64           # 每次調整網路，從記住的經驗裡抽 64 筆一起看
WARMUP = 1000        # 先存夠 1000 筆經驗才開始調整
LEARN_EVERY = 4      # 每做 4 次決定調整一次網路
SYNC_EVERY = 500     # 每調整 500 次，把「算目標用的網路」更新成現在的網路
EXPLORE_START = 0.1  # 一開始有 10% 的決定是亂選的
EXPLORE_END = 0.01   # 之後慢慢降到 1%
EXPLORE_FRAMES = 150000  # 玩到第 15 萬幀時降完，之後維持 1%
TOTAL_FRAMES = 400000    # 每次訓練總共玩 40 萬幀
CHECK_EVERY = 10000      # 每玩 1 萬幀停下來，在驗證關卡測一次
GOAL = 18                # 驗證關卡 20 關過 18 關算「學會了」
TRAIN_LEVEL = 100000     # 訓練關卡從第 10 萬關開始編號，不會和驗證、測試關卡重疊
OUTPUT = Path(__file__).resolve().parents[2] / "notes" / "19_stanford" / "network.json"

# PyTorch 預設用 32-bit 的小數。改成 64-bit，匯出的權重拿到 JS 算才會得到同樣的數字。
torch.set_default_dtype(torch.float64)


def create_network() -> nn.Sequential:
    """輸入 5 個數字，輸出「繼續跑」和「跳」各值幾分"""
    return nn.Sequential(nn.Linear(5, HIDDEN), nn.ReLU(), nn.Linear(HIDDEN, HIDDEN), nn.ReLU(), nn.Linear(HIDDEN, 2))


def export(network: nn.Sequential) -> list[dict]:
    """把網路的權重換成一般的數字清單，才能存成 JSON、交給 forward 和 JS 用"""
    return [{"weights": layer.weight.tolist(), "biases": layer.bias.tolist()}
            for layer in network if isinstance(layer, nn.Linear)]


def train(group: str, seed: int, total_frames: int = TOTAL_FRAMES) -> dict:
    """訓練一次。回傳學習曲線、驗證成績最好的那一版網路，和它在測試關卡的成績"""
    with_frames = GROUPS[group]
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
        game = create_game(TRAIN_LEVEL + seed * 100000 + episode)
        state = observe(game, with_frames)
        while not game.over:
            # 探索率從 10% 慢慢降到 1%
            explore = max(EXPLORE_END, EXPLORE_START - (EXPLORE_START - EXPLORE_END) * frames / EXPLORE_FRAMES)
            if rng.random() < explore:
                action = rng.randrange(2)
            else:
                with torch.no_grad():
                    action = int(network(torch.tensor(state)).argmax())
            reward, elapsed, crashed = act(game, action)
            following = observe(game, with_frames)
            experience = (state, action, reward, elapsed, following, crashed)
            if len(memory) < MEMORY:
                memory.append(experience)
            else:
                memory[cursor] = experience
                cursor = (cursor + 1) % MEMORY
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
                result = summary(layers, VALIDATION_LEVELS, with_frames)
                point = {"frames": frames // CHECK_EVERY * CHECK_EVERY, "cleared": result["cleared"], "average": result["average"]}
                curve.append(point)
                if best is None or (point["cleared"], point["average"]) > (best["cleared"], best["average"]):
                    best = {**point, "layers": layers}
            if frames >= total_frames: break

    assert best is not None   # 訓練一定超過 1 萬幀，至少測過一次
    reached = next((point["frames"] for point in curve if point["cleared"] >= GOAL), None)
    return {
        "group": group, "seed": seed, "episodes": episode, "curve": curve,
        "reached": reached,     # 第一次在驗證關卡過 18 關時，已經玩了幾幀。一直沒達到就是 None
        "best": {"frames": best["frames"], "cleared": best["cleared"], "average": best["average"]},
        "layers": best["layers"],
        "test": summary(best["layers"], TEST_LEVELS, with_frames),
    }


def run(job: tuple[str, int]) -> dict:
    return train(*job)


if __name__ == "__main__":
    jobs = [(group, seed) for group in GROUPS for seed in SEEDS]
    with ProcessPoolExecutor(max_workers=min(len(jobs), 10)) as pool:
        runs = list(pool.map(run, jobs))
    result = {
        "validation_levels": list(VALIDATION_LEVELS), "test_levels": list(TEST_LEVELS),
        "seeds": list(SEEDS), "total_frames": TOTAL_FRAMES, "check_every": CHECK_EVERY, "goal": GOAL, "clear_frames": CLEAR_FRAMES,
        "inputs": {"far": FAR, "tallest": TALLEST, "widest": WIDEST, "far_frames": FAR_FRAMES, "max_speed": MAX_SPEED},
        "runs": runs,
    }
    OUTPUT.write_text(json.dumps(result, ensure_ascii=False, separators=(",", ":")) + "\n")
    for item in runs:
        print(f"{item['group']:6} 種子 {item['seed']}  學會時玩了 {item['reached']} 幀  "
              f"驗證最好 {item['best']['cleared']:2}/20（第 {item['best']['frames']} 幀）  "
              f"測試 {item['test']['cleared']:2}/20 平均 {item['test']['average']:.1f}", file=sys.stderr)
    print(f"結果已寫到 {OUTPUT}")
