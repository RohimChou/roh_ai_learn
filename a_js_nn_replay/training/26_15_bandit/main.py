"""第 15 題用三台拉霸機示範多臂吃角子老虎機問題（multi-armed bandit）。"""
from dataclasses import dataclass

PULLS = 100
MACHINES = "ABC"
STRATEGIES = ("random", "greedy", "epsilon")


def draws(seed):
    """用相同的整數亂數序列，讓 Python 和瀏覽器能重播同一場實驗。"""
    state = seed
    while True:
        state = state * 16807 % 2147483647
        yield state / 2147483647


@dataclass(frozen=True)
class Round:
    rates: tuple
    rewards: tuple
    explore_draw: float
    choice_draw: float


def environment(seed, switch):
    """先決定每一步每台的結果，策略只能看到自己選的那台。"""
    if not 1 <= seed <= 1000000:
        raise ValueError("場次編號必須介於 1 到 1000000。")
    random = draws(seed)
    # 先跳過相鄰種子很接近的第一個亂數，再打亂機台的位置。
    next(random)
    rates = [0.2, 0.45, 0.8]
    for last in (2, 1):
        other = int(next(random) * (last + 1))
        rates[last], rates[other] = rates[other], rates[last]

    rounds = []
    for step in range(1, PULLS + 1):
        if switch and step == 51:
            best, worst = rates.index(max(rates)), rates.index(min(rates))
            rates[best], rates[worst] = rates[worst], rates[best]
        rewards = tuple(int(next(random) < rate) for rate in rates)
        rounds.append(Round(tuple(rates), rewards, next(random), next(random)))
    return rounds


def choose(strategy, epsilon, counts, wins, explore_draw, choice_draw):
    """策略只拿得到過去的紀錄和抽籤值，不能偷看中獎率。"""
    if strategy == "random":
        return int(choice_draw * 3), "random"
    # 先各試一次，讓兩個比較勝率的策略都有資料可用。
    if 0 in counts:
        return counts.index(0), "first"
    if strategy == "epsilon" and explore_draw < epsilon:
        return int(choice_draw * 3), "explore"

    estimates = [won / count for won, count in zip(wins, counts)]
    best = [index for index, estimate in enumerate(estimates) if estimate == max(estimates)]
    return best[int(choice_draw * len(best))], "exploit"


def run(rounds, strategy, epsilon=0.2, fixed=None):
    """每次行動（action）只會收到一個獎勵（reward），中獎得 1 分，沒中得 0 分。"""
    counts = [0, 0, 0]
    wins = [0, 0, 0]
    history = []
    for turn in rounds:
        if fixed is None:
            arm, reason = choose(strategy, epsilon, counts, wins, turn.explore_draw, turn.choice_draw)
        else:
            arm, reason = fixed, "fixed"
        reward = turn.rewards[arm]
        counts[arm] += 1
        wins[arm] += reward
        history.append((arm, reason, reward, sum(wins)))
    return history


def trained_arm(history):
    """展示時固定選訓練後估計勝率最高的一台，同分取代號最前面的一台。"""
    def estimate(arm):
        results = [reward for choice, _, reward, _ in history if choice == arm]
        return sum(results) / len(results) if results else -1
    return max(range(3), key=estimate)


def demonstration(seed, rounds, history):
    """展示沿用同一組機率，改用另一批抽獎結果。"""
    random = draws(seed + 1000000)
    test = [Round(turn.rates, tuple(int(next(random) < rate) for rate in turn.rates), 0, 0) for turn in rounds]
    return run(test, "fixed", fixed=trained_arm(history))


if __name__ == "__main__":
    for switch in (False, True):
        rounds = environment(15, switch)
        print("第 51 次交換機率" if switch else "全程固定機率")
        for strategy in STRATEGIES:
            history = run(rounds, strategy)
            arm = trained_arm(history)
            demo = demonstration(15, rounds, history)
            print(f"{strategy} 前半場得 {history[49][3]} 分，全場得 {history[-1][3]} 分。"
                  f"訓練後固定選 {MACHINES[arm]} 台，在新一局得 {demo[-1][3]} 分。")
