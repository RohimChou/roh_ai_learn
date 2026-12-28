"""在 3×3 的冰地上用 Q 學習（Q-learning）練習 500 局，再讓兩張表各在冰面上測試 1000 局。"""
import json
import random
from pathlib import Path

# 地圖：位置寫成 (列, 欄)。列 0 是上排，列 1 是中排，列 2 是下排。
# 下排由左到右是起點、懸崖、寶藏。機器人走進懸崖或寶藏，這一局就結束。
START, CLIFF, GOAL = (2, 0), (2, 1), (2, 2)
STEPS = {"up": (-1, 0), "down": (1, 0), "left": (0, -1), "right": (0, 1)}
REWARDS = {GOAL: 10, CLIFF: -10}
# 甲在不滑的地面練習，乙在會滑的冰面練習。滑倒時機器人往下滑一格。
SLIPS = {"dry": 0, "icy": 0.3}
DISCOUNT = 0.9
STEP_SIZE = 0.1
EXPLORATION_RATE = 0.2
EPISODES = 500
TESTS = 1000
SHOWN_TESTS = 20
STEP_LIMIT = 40
SEED = 49
OUTPUT = Path(__file__).with_name("replay.json")
FIELDS = ("episode", "row", "column", "direction", "reason", "slipped",
          "next_row", "next_column", "reward", "next_best", "old", "new")


def move(cell, direction):
    return cell[0] + STEPS[direction][0], cell[1] + STEPS[direction][1]


def new_table():
    """每一格只記走得到的方向，一開始都是 0 分。懸崖和寶藏是終點，不用記。"""
    table = [[{} for _ in range(3)] for _ in range(3)]
    for row in range(3):
        for column in range(3):
            if (row, column) in REWARDS:
                continue
            for direction in STEPS:
                next_row, next_column = move((row, column), direction)
                if 0 <= next_row < 3 and 0 <= next_column < 3:
                    table[row][column][direction] = 0
    return table


def choose(row, learn, rng):
    """回傳要走的方向和理由。測試時不探索，只選估計最高的方向。"""
    # 探索：不看估計，隨機選一個方向。
    if learn and rng.random() < EXPLORATION_RATE:
        return rng.choice(list(row)), "explore"
    best = [direction for direction, value in row.items() if value == max(row.values())]
    # 幾個方向一樣高時，隨機選其中一個。
    if learn and len(best) > 1:
        return rng.choice(best), "tie"
    return best[0], "best"


def land(cell, direction, slip, rng):
    """回傳機器人實際走到哪一格。起點是平地，不會滑。"""
    if cell != START and slip and rng.random() < slip:
        return move(cell, "down")
    return move(cell, direction)


def update_value(old, reward, next_best, discount, step_size):
    target = reward
    if next_best is not None:
        target += discount * next_best
    # 只往目標修正 step_size 這麼多成。四捨五入到小數第二位，畫面上的算式才能驗算。
    return round(old + step_size * (target - old), 2)


def walk(table, slip, episodes, learn, rng, step_size=STEP_SIZE):
    frames = []
    for episode in range(1, episodes + 1):
        cell, steps = START, 0
        while cell not in REWARDS and steps < STEP_LIMIT:
            steps += 1
            row = table[cell[0]][cell[1]]
            direction, reason = choose(row, learn, rng)
            following = land(cell, direction, slip, rng)
            reward = REWARDS.get(following, 0)
            # 只讀移動當下的紀錄。走進懸崖或寶藏後沒有下一格。
            next_best = None if following in REWARDS else max(table[following[0]][following[1]].values())
            old = row[direction]
            # 機器人更新的是它選的方向，不是實際滑去的方向。
            new = update_value(old, reward, next_best, DISCOUNT, step_size) if learn else old
            row[direction] = new
            frames.append([episode, *cell, direction, reason, int(following != move(cell, direction)),
                           *following, reward, next_best, old, new])
            cell = following
    return frames


def summarize(frames):
    """統計測試時掉下懸崖幾局、拿到寶藏幾局、平均每局拿幾分。"""
    steps = [dict(zip(FIELDS, frame)) for frame in frames]
    # 走進懸崖或寶藏的那一步才有分數，其他步都是 0 分。
    scores = [step["reward"] for step in steps if step["reward"]]
    falls = sum(score < 0 for score in scores)
    episodes = steps[-1]["episode"]
    return dict(episodes=episodes, falls=falls, treasures=len(scores) - falls,
                average=round(sum(scores) / episodes, 2))


def exact(slip):
    """反覆代入算式，算出每一格長期平均值幾分。機器人不知道這張表，只用來對照。"""
    table = new_table()
    for _ in range(500):
        for row in range(3):
            for column in range(3):
                for direction in table[row][column]:
                    wanted, slid = move((row, column), direction), move((row, column), "down")
                    chance = slip if (row, column) != START else 0
                    table[row][column][direction] = sum(
                        weight * (REWARDS.get(cell, 0) + (0 if cell in REWARDS
                                                         else DISCOUNT * max(table[cell[0]][cell[1]].values())))
                        for weight, cell in ((1 - chance, wanted), (chance, slid)) if weight)
    return [[{direction: round(value, 2) for direction, value in cell.items()} for cell in row] for row in table]


def experiment(seed=SEED, step_size=STEP_SIZE, slips=SLIPS):
    result = {}
    for name, slip in slips.items():
        rng = random.Random(seed)
        table = new_table()
        learn = walk(table, slip, EPISODES, True, rng, step_size)
        # 兩張表都放到會滑的冰面上測試，測試時不探索，也不改表。
        tests = walk(table, SLIPS["icy"], TESTS, False, rng)
        result[name] = dict(slip=slip, step_size=step_size, learn=learn, table=table, exact=exact(slip),
                            test=summarize(tests), demo=[frame for frame in tests if frame[0] <= SHOWN_TESTS])
    return result


if __name__ == "__main__":
    data = dict(fields=FIELDS, discount=DISCOUNT, **experiment())
    OUTPUT.write_text(json.dumps(data, separators=(",", ":")) + "\n", encoding="utf-8")
