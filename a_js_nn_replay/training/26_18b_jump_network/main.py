"""恐龍改用神經網路估「繼續跑」和「跳」各值幾分。甲照抄第 18A 題乙的分數表，乙自己玩、自己學。"""
import json
import random
from pathlib import Path

import torch
from torch import nn

# 遊戲規則和第 18A 題相同。距離一律用公分的整數記，網路讀的時候才換成公尺。
SPEED = 100        # 障礙物每格畫面靠近 100 公分
AIR = 2            # 恐龍跳一次會在空中 2 格畫面
TOO_CLOSE = 150    # 恐龍在地上時，障礙物進到 150 公分以內就撞上
PASSED = 50        # 恐龍落地時，障礙物在 50 公分以內就算跳過
START = (500, 600)  # 每局的起始距離是 500 到 599 公分之間的隨機整數
CLEAR_REWARD = 10
HIT_REWARD = -10
JUMP_COST = 1
ACTIONS = ("run", "jump")  # 網路的兩個輸出照這個順序排
DISCOUNT = 0.9
EXPLORATION_RATE = 0.2
# 網路有 12 顆 ReLU。折點從 1.2 公尺開始每 0.4 公尺放一顆，沒有一顆剛好放在答案的 2.5 公尺。
KINKS = [round(1.2 + 0.4 * index, 1) for index in range(12)]
STEP_SIZE = 0.01   # Adam 的步長
EPOCHS = 1000      # 甲把整張表看過幾輪
EPISODES = 300     # 乙自己玩幾局，和第 18A 題一樣
TEST_EVERY = 10    # 乙每練習 10 局就停下來測試一次
TESTS = 1000
SHOWN_TESTS = 20
CHECKPOINTS = (30, 100, 300, 1000, 3000)
CURVE_SEEDS = 20
SEED = 18
TABLE = Path(__file__).parents[1] / "26_18a_jump" / "replay.json"
OUTPUT = Path(__file__).with_name("replay.json")
FIELDS = ("episode", "distance", "action", "reason", "next_distance", "reward", "outcome", "next_best", "old", "new")

# PyTorch 預設用 32-bit 的小數。改成 64-bit，換一台電腦重跑才會得到同樣的數字。
torch.set_default_dtype(torch.float64)


def move(distance, action):
    """回傳 (下一個距離, 這一步的獎勵, 結果)。結果是 clear（跳過）、hit（撞上）或 None（這一局還沒結束）。"""
    if action == "jump":
        following = distance - AIR * SPEED
        if following < PASSED:
            return following, CLEAR_REWARD - JUMP_COST, "clear"
        if following < TOO_CLOSE:
            return following, HIT_REWARD - JUMP_COST, "hit"
        return following, -JUMP_COST, None
    following = distance - SPEED
    if following < TOO_CLOSE:
        return following, HIT_REWARD, "hit"
    return following, 0, None


def create_network():
    """距離（公尺）→ 12 顆 ReLU → 兩個輸出：「繼續跑」和「跳」各值幾分。"""
    network = nn.Sequential(nn.Linear(1, len(KINKS)), nn.ReLU(), nn.Linear(len(KINKS), len(ACTIONS)))
    # 固定起始值：每顆 ReLU 的斜率是 1，折點照 KINKS 鋪開。輸出層全部是 0，所以一開始每個距離都估 0 分。
    with torch.no_grad():
        network[0].weight[:] = 1.0
        network[0].bias[:] = -torch.tensor(KINKS)
        network[2].weight[:] = 0.0
        network[2].bias[:] = 0.0
    return network


def estimate(network, distances):
    """回傳網路對每個距離的估計，每列是 [繼續跑, 跳]。例：223 公分先換成 2.23 公尺再丟進網路。"""
    with torch.no_grad():  # 只是查分數，不是訓練，不用記錄怎麼算的
        return network(torch.tensor([[distance / 100] for distance in distances])).tolist()


def weights(network):
    """把 50 個參數排成一列給網頁畫曲線：12 個斜率、12 個偏差值、輸出層 24 個權重和 2 個偏差值。"""
    return [round(value, 5) for parameter in network.parameters() for value in parameter.flatten().tolist()]


def copy_table(table):
    """甲：答案是現成的。網路每一輪把 450 個距離的答案全部看過一次，再調整參數。"""
    distances = list(range(TOO_CLOSE, START[1]))
    inputs = torch.tensor([[distance / 100] for distance in distances])
    # 乙的表每 50 公分一列。例：223 公分查第 4 列。
    answers = torch.tensor([[table[distance // 50][action] for action in ACTIONS] for distance in distances])
    network = create_network()
    optimizer = torch.optim.Adam(network.parameters(), lr=STEP_SIZE)
    frames = []
    for epoch in range(EPOCHS + 1):
        loss = ((network(inputs) - answers) ** 2).mean()  # 網路的估計和表上的分數平均差多少（平方後平均）
        # 前 50 輪每輪記一次，之後每 10 輪記一次。
        if epoch <= 50 or epoch % 10 == 0:
            frames.append(dict(epoch=epoch, loss=round(loss.item(), 2), clears=test(network)["clears"], weights=weights(network)))
        # 最後一輪只記錄，不再調整，重播的最後一個畫面才會等於測試用的網路。
        if epoch == EPOCHS: break
        optimizer.zero_grad()
        loss.backward()
        optimizer.step()
    return network, frames


def choose(values, learn, rng):
    """回傳要做的動作和理由。values 是網路對這個距離的估計 [繼續跑, 跳]。"""
    if learn and rng.random() < EXPLORATION_RATE:
        return rng.choice(ACTIONS), "explore"
    if learn and values[0] == values[1]:
        return rng.choice(ACTIONS), "tie"
    return ACTIONS[values[1] > values[0]], "best"


def learn_once(network, optimizer, distance, action, target):
    """乙：只用剛才這一步的經驗調整參數，讓網路在這個距離、這個動作的估計靠近目標。"""
    predict = network(torch.tensor([[distance / 100]]))[0, ACTIONS.index(action)]
    loss = 0.5 * (predict - target) ** 2
    optimizer.zero_grad()
    loss.backward()
    optimizer.step()


def play(network, optimizer, episodes, rng, first=1, record=True):
    """乙自己玩 episodes 局，每一步都更新一次網路。回傳每一步的紀錄和更新後的參數。"""
    frames, snapshots = [], []
    for episode in range(first, first + episodes):
        distance, outcome = rng.randrange(*START), None
        while outcome is None:
            values = estimate(network, [distance])[0]
            action, reason = choose(values, True, rng)
            following, reward, outcome = move(distance, action)
            # 分數四捨五入到小數第二位，畫面上的算式才能驗算。這一局結束就沒有下一步可查。
            old = round(values[ACTIONS.index(action)], 2)
            next_best = None if outcome else round(max(estimate(network, [following])[0]), 2)
            target = reward if outcome else reward + DISCOUNT * next_best
            learn_once(network, optimizer, distance, action, target)
            if record:
                new = round(estimate(network, [distance])[0][ACTIONS.index(action)], 2)
                frames.append([episode, distance, action, reason, following, reward, outcome, next_best, old, new])
                snapshots.append(weights(network))
            distance = following
    return frames, snapshots


def test(network, seed=SEED, shown=0):
    """測試 1000 局：不探索，也不更新網路。回傳成績，shown 大於 0 時也回傳前幾局的逐步紀錄。"""
    values = estimate(network, range(START[1]))
    rng, frames, clears, total = random.Random(seed + 1), [], 0, 0
    for episode in range(1, TESTS + 1):
        distance, outcome = rng.randrange(*START), None
        while outcome is None:
            action, reason = choose(values[distance], False, rng)
            following, reward, outcome = move(distance, action)
            if episode <= shown:
                old = round(values[distance][ACTIONS.index(action)], 2)
                next_best = None if outcome else round(max(values[following]), 2)
                frames.append([episode, distance, action, reason, following, reward, outcome, next_best, old, old])
            distance, total = following, total + reward
        clears += outcome == "clear"
    result = dict(episodes=TESTS, clears=clears, hits=TESTS - clears, average=round(total / TESTS, 2))
    return (result, frames) if shown else result


def self_play(seed=SEED):
    """乙練習 300 局，每 10 局測試一次，看成功率穩不穩。"""
    network, rng = create_network(), random.Random(seed)
    optimizer = torch.optim.Adam(network.parameters(), lr=STEP_SIZE)
    frames, snapshots, progress = [], [], []
    for first in range(1, EPISODES + 1, TEST_EVERY):
        more, shots = play(network, optimizer, TEST_EVERY, rng, first)
        frames, snapshots = frames + more, snapshots + shots
        progress.append(test(network, seed)["clears"])
    return network, frames, snapshots, progress


def curve(seed):
    """換一個亂數種子讓乙重練，回傳練習到每個檢查點時測試 1000 局跳過幾局。"""
    network, rng, done, clears = create_network(), random.Random(seed), 0, []
    optimizer = torch.optim.Adam(network.parameters(), lr=STEP_SIZE)
    for checkpoint in CHECKPOINTS:
        play(network, optimizer, checkpoint - done, rng, done + 1, record=False)
        done = checkpoint
        clears.append(test(network, seed)["clears"])
    return clears


def curves():
    """乙換 20 個亂數種子練習，回傳每個檢查點的平均、最低和最高成功率（百分比）。"""
    runs = [curve(seed) for seed in range(CURVE_SEEDS)]
    columns = list(zip(*runs))
    return dict(average=[round(100 * sum(column) / (CURVE_SEEDS * TESTS), 1) for column in columns],
                lowest=[round(100 * min(column) / TESTS, 1) for column in columns],
                highest=[round(100 * max(column) / TESTS, 1) for column in columns])


def build():
    previous = json.loads(TABLE.read_text(encoding="utf-8"))
    table = previous["fine"]["table"]
    copied, epochs = copy_table(table)
    copy_result, copy_demo = test(copied, shown=SHOWN_TESTS)
    played, learn, snapshots, progress = self_play()
    self_result, self_demo = test(played, shown=SHOWN_TESTS)
    return dict(fields=FIELDS, discount=DISCOUNT, step_size=STEP_SIZE, speed=SPEED, air=AIR, too_close=TOO_CLOSE,
                passed=PASSED, start=START, kinks=KINKS, epochs=EPOCHS, test_every=TEST_EVERY, checkpoints=CHECKPOINTS,
                # 第 18A 題的分數表和成績，給網頁並排比較。
                table=table, table_curves=previous["curves"],
                table_tests={name: previous[name]["test"] for name in ("coarse", "fine")},
                initial=weights(create_network()),
                copy=dict(frames=epochs, test=copy_result, demo=copy_demo, weights=weights(copied)),
                self=dict(learn=learn, snapshots=snapshots, progress=progress, test=self_result, demo=self_demo,
                          weights=weights(played), curves=curves()))


if __name__ == "__main__":
    OUTPUT.write_text(json.dumps(build(), separators=(",", ":")) + "\n", encoding="utf-8")
