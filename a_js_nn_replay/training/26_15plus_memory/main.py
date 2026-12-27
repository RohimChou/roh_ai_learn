"""第 15+ 題沿用第 15 題的環境和探索機率，單獨比較兩種估計方法。"""
from importlib import import_module
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
bandit = import_module("26_15_bandit.main")


def update_value(previous, reward, alpha):
    """第一次拉某台就用該次結果當起點，之後每次只移動差距的 α 倍。"""
    if previous is None:
        return reward
    return previous + alpha * (reward - previous)


def train(rounds, alpha=None):
    """α 留空時沿用第 15 題的樣本平均法。兩種方法都用 20% 的機率探索。"""
    counts = [0, 0, 0]
    wins = [0, 0, 0]
    values = [None, None, None]
    history = []
    for turn in rounds:
        if 0 in counts:
            arm, reason = counts.index(0), "first"
        elif turn.explore_draw < 0.2:
            arm, reason = int(turn.choice_draw * 3), "explore"
        else:
            best = [i for i, value in enumerate(values) if value == max(values)]
            arm, reason = best[int(turn.choice_draw * len(best))], "exploit"

        reward = turn.rewards[arm]
        counts[arm] += 1
        wins[arm] += reward
        if alpha is None:
            values[arm] = wins[arm] / counts[arm]
        else:
            values[arm] = update_value(values[arm], reward, alpha)
        history.append([arm, reason, reward, sum(wins), values.copy()])
    return history


def demonstrate(seed, rounds, history):
    """訓練後固定選估計最高的機台，另抽一批結果。"""
    values = history[-1][-1]
    arm = values.index(max(values))
    random = bandit.draws(seed + 1000000)
    score = 0
    for turn in rounds:
        rewards = [int(next(random) < rate) for rate in turn.rates]
        score += rewards[arm]
        yield [arm, score]


if __name__ == "__main__":
    for swap in (False, True):
        print("第 51 次交換機率" if swap else "機率固定")
        for alpha in (None, 0.1, 0.3):
            runs = [train(bandit.environment(seed, swap), alpha) for seed in range(1, 101)]
            total = sum(run[-1][3] for run in runs) / len(runs)
            second = sum(run[-1][3] - run[49][3] for run in runs) / len(runs)
            method = "樣本平均" if alpha is None else f"固定步長 α={alpha}"
            print(f"{method} 在 100 場的後半場平均得 {second:.2f} 分，全場平均得 {total:.2f} 分。")
