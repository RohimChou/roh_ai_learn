"""恐龍用 Q 學習（Q-learning）練習跳過障礙。距離是連續的數字，三台機器人把距離切成不同寬度的段再查表。"""
import json
import random
from pathlib import Path

# 距離一律用公分的整數記，畫面上才換成公尺，這樣不會有小數誤差。
SPEED = 100        # 障礙物每格畫面靠近 100 公分
AIR = 2            # 恐龍跳一次會在空中 2 格畫面
TOO_CLOSE = 150    # 恐龍在地上時，障礙物進到 150 公分以內就撞上
PASSED = 50        # 恐龍落地時，障礙物在 50 公分以內就算跳過
START = (500, 600)  # 每局的起始距離是 500 到 599 公分之間的隨機整數
CLEAR_REWARD = 10
HIT_REWARD = -10
JUMP_COST = 1      # 恐龍每跳一次扣 1 分，機器人才不會亂跳
ACTIONS = ("run", "jump")  # run 是這一格先不跳，等障礙物再靠近；jump 是起跳
# 三台機器人各把距離切成多寬的一段。例：甲每 100 公分一段，250 和 280 公分查同一列。
WIDTHS = {"coarse": 100, "fine": 50, "tiny": 1}
SHOWN = ("coarse", "fine")  # 練習頁只逐步重播甲和乙，丙的表有 600 列，只列成績
DISCOUNT = 0.9
STEP_SIZE = 0.1
EXPLORATION_RATE = 0.2
EPISODES = 300
TESTS = 1000
SHOWN_TESTS = 20
CHECKPOINTS = (30, 100, 300, 1000, 3000)
CURVE_SEEDS = 20
SEED = 18
OUTPUT = Path(__file__).with_name("replay.json")
FIELDS = ("episode", "distance", "action", "reason", "next_distance", "reward", "outcome", "next_best", "old", "new")


def new_table(width):
    """每一段距離佔一列，每列記「繼續跑」和「跳」各值幾分，一開始都是 0 分。"""
    return [{action: 0 for action in ACTIONS} for _ in range(START[1] // width)]


def row_of(distance, width):
    """回傳這個距離要查表上的第幾列。例：寬度 100 時，250 和 280 公分都查第 2 列。"""
    return distance // width


def move(distance, action):
    """回傳 (下一個距離, 這一步的獎勵, 結果)。結果是 clear（跳過）、hit（撞上）或 None（這一局還沒結束）。"""
    if action == "jump":
        following = distance - AIR * SPEED
        # 恐龍落地時障礙物已經在腳下或身後，算跳過。
        if following < PASSED:
            return following, CLEAR_REWARD - JUMP_COST, "clear"
        # 恐龍太早跳，落地時障礙物已經太近，來不及再跳。
        if following < TOO_CLOSE:
            return following, HIT_REWARD - JUMP_COST, "hit"
        return following, -JUMP_COST, None
    following = distance - SPEED
    if following < TOO_CLOSE:
        return following, HIT_REWARD, "hit"
    return following, 0, None


def choose(row, learn, rng):
    """回傳要做的動作和理由。測試時不探索，只選估計最高的動作。"""
    # 探索：不看估計，隨機選一個動作。
    if learn and rng.random() < EXPLORATION_RATE:
        return rng.choice(ACTIONS), "explore"
    best = [action for action in ACTIONS if row[action] == max(row.values())]
    # 兩個動作一樣高時，隨機選其中一個。
    if learn and len(best) > 1:
        return rng.choice(best), "tie"
    return best[0], "best"


def update_value(old, reward, next_best, discount, step_size):
    target = reward
    if next_best is not None:
        target += discount * next_best
    # 只往目標修正 step_size 這麼多成。四捨五入到小數第二位，畫面上的算式才能驗算。
    return round(old + step_size * (target - old), 2)


def play(table, width, episodes, learn, rng, first=1):
    frames = []
    for episode in range(first, first + episodes):
        distance, outcome = rng.randrange(*START), None
        while outcome is None:
            # 機器人看不到精確的距離，只知道距離落在哪一段。
            row = table[row_of(distance, width)]
            action, reason = choose(row, learn, rng)
            following, reward, outcome = move(distance, action)
            # 只讀移動當下的紀錄。跳過或撞上以後這一局結束，沒有下一列可查。
            next_best = None if outcome else max(table[row_of(following, width)].values())
            old = row[action]
            new = update_value(old, reward, next_best, DISCOUNT, STEP_SIZE) if learn else old
            row[action] = new
            frames.append([episode, distance, action, reason, following, reward, outcome, next_best, old, new])
            distance = following
    return frames


def summarize(frames):
    """統計測試時跳過幾局、撞上幾局、平均每局拿幾分。"""
    steps = [dict(zip(FIELDS, frame)) for frame in frames]
    episodes = steps[-1]["episode"]
    clears = sum(step["outcome"] == "clear" for step in steps)
    return dict(episodes=episodes, clears=clears, hits=episodes - clears,
                average=round(sum(step["reward"] for step in steps) / episodes, 2))


def experiment(seed=SEED):
    """甲和乙各練習 300 局，再用同一批起始距離各測試 1000 局。"""
    result = {}
    for name in SHOWN:
        width = WIDTHS[name]
        table = new_table(width)
        learn = play(table, width, EPISODES, True, random.Random(seed))
        # 測試時不探索，也不改表。兩台機器人用同一串亂數，遇到的起始距離相同。
        tests = play(table, width, TESTS, False, random.Random(seed + 1))
        result[name] = dict(width=width, learn=learn, table=table, test=summarize(tests),
                            demo=[frame for frame in tests if frame[0] <= SHOWN_TESTS])
    return result


def curve(width, seed):
    """回傳練習到每個檢查點時，測試 1000 局跳過幾局。"""
    rng, table, done, clears = random.Random(seed), new_table(width), 0, []
    for checkpoint in CHECKPOINTS:
        play(table, width, checkpoint - done, True, rng, done + 1)
        done = checkpoint
        clears.append(summarize(play(table, width, TESTS, False, random.Random(seed + 1)))["clears"])
    return clears


def curves():
    """三種切法各換 20 個亂數種子練習，回傳每個檢查點平均的成功率（百分比）。"""
    result = {}
    for name, width in WIDTHS.items():
        runs = [curve(width, seed) for seed in range(CURVE_SEEDS)]
        result[name] = [round(100 * sum(run[index] for run in runs) / (CURVE_SEEDS * TESTS), 1)
                        for index in range(len(CHECKPOINTS))]
    return result


def build():
    return dict(fields=FIELDS, discount=DISCOUNT, step_size=STEP_SIZE, speed=SPEED, air=AIR,
                too_close=TOO_CLOSE, passed=PASSED, start=START, widths=WIDTHS,
                checkpoints=CHECKPOINTS, curves=curves(), **experiment())


if __name__ == "__main__":
    OUTPUT.write_text(json.dumps(build(), separators=(",", ":")) + "\n", encoding="utf-8")
