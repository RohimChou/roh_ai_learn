"""第 16A 題比較共用和分房記錄的情境式拉霸機（contextual bandit）。"""
from importlib import import_module
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
bandit = import_module("26_15_bandit.main")
RATES = ((0.8, 0.45, 0.2), (0.2, 0.45, 0.8))


def rounds(seed):
    """房間各有一半機會出現，選台不影響下一次的房間。"""
    random = bandit.draws(seed)
    next(random)
    turns = []
    for _ in range(bandit.PULLS):
        room = int(next(random) * 2)
        rewards = [int(next(random) < rate) for rate in RATES[room]]
        turns.append((room, rewards, next(random), next(random)))
    return turns


def train(turns, separate):
    """共用時只讀第 0 列，分房時用房間編號決定要讀寫哪一列。"""
    size = 2 if separate else 1
    counts = [[0] * 3 for _ in range(size)]
    wins = [[0] * 3 for _ in range(size)]
    score = 0
    history = []
    for room, rewards, explore_draw, choice_draw in turns:
        index = room if separate else 0
        arm, reason = bandit.choose("epsilon", 0.2, counts[index], wins[index], explore_draw, choice_draw)
        reward = rewards[arm]
        counts[index][arm] += 1
        wins[index][arm] += reward
        score += reward
        # 複製每一步的記憶，才能跟網頁逐格核對。
        rows = [[counts[i].copy(), wins[i].copy()] for i in range(size)]
        history.append([index, arm, reason, reward, score, rows])
    return history


def best_arm(row):
    """展示時選估計值最高的機台，並列時選代號最前面的一台。"""
    counts, wins = row
    return max(range(3), key=lambda arm: wins[arm] / counts[arm] if counts[arm] else -1)


def test_policy(turns, rows):
    """使用另一批房間和獎勵驗證訓練效果，展示時不再更新表格。"""
    score = 0
    history = []
    for room, rewards, _, _ in turns:
        index = room if len(rows) == 2 else 0
        arm = best_arm(rows[index])
        score += rewards[arm]
        history.append([index, arm, "fixed", rewards[arm], score, rows])
    return history


def experiment(seed):
    training = rounds(seed)
    testing = rounds(seed + 1000000)
    for separate in (False, True):
        learned = train(training, separate)
        yield learned, test_policy(testing, learned[-1][-1])


if __name__ == "__main__":
    runs = [list(experiment(seed)) for seed in range(1, 101)]
    for i, name in enumerate(("共用", "分房")):
        for phase, label in enumerate(("訓練", "展示")):
            scores = [run[i][phase][-1][4] for run in runs]
            print(f"{name}模型在{label}第 16 場拿到 {scores[15]} 分，前 100 場平均拿到 {sum(scores) / 100:.2f} 分。")
