"""在岔路上用 Q 學習（Q-learning）練習 20 局，再凍結兩張表各走一局。"""
import json
import random
from pathlib import Path

# 地圖：MOVES[位置][方向] 記著 (下一個位置, 這一步的獎勵)。
# 位置 0 是起點，1 是第二格，2 是第三格。
# 下一個位置是 None 代表拿到寶藏，這一局結束。
# 例：往右三步依序拿 1、2、10 分，往左走拿 0 分。
MOVES = (
    {"up": (None, 4), "right": (1, 1)},
    {"left": (0, 0), "right": (2, 2)},
    {"left": (1, 0), "right": (None, 10)},
)
DISCOUNT = 0.9
STEP_SIZE = 1
EXPLORATION_RATE = 0.2
EPISODES = 20
SEED = 303
OUTPUT = Path(__file__).with_name("replay.json")


def new_table():
    """每個位置的每個方向各記一個估計，一開始都是 0 分。"""
    return [{direction: 0 for direction in moves} for moves in MOVES]


def choose(row, learn, rng):
    """回傳要走的方向和理由。展示時不探索，只選估計最高的方向。"""
    # 探索：不看估計，隨機選一個方向。
    if learn and rng.random() < EXPLORATION_RATE:
        return rng.choice(list(row)), "explore"
    best = [direction for direction, value in row.items() if value == max(row.values())]
    # 幾個方向一樣高時，隨機選其中一個。
    if learn and len(best) > 1:
        return rng.choice(best), "tie"
    return best[0], "best"


def update_value(old, reward, next_best, discount, step_size):
    target = reward
    if next_best is not None:
        target += discount * next_best
    # 四捨五入到小數第六位，避免 2.8 變成 2.8000000000000003。
    return round(old + step_size * (target - old), 6)


def walk(table, discount, episodes, learn, rng):
    frames = []
    for episode in range(1, episodes + 1):
        position, score = 0, 0
        while position is not None:
            before = [row.copy() for row in table]
            direction, reason = choose(table[position], learn, rng)
            following, reward = MOVES[position][direction]
            score += reward
            # 只讀移動當下的紀錄。拿到寶藏後沒有下一格。
            next_best = None if following is None else max(table[following].values())
            if learn:
                table[position][direction] = update_value(
                    before[position][direction], reward, next_best, discount, STEP_SIZE
                )
            frames.append(dict(episode=episode, position=position, direction=direction,
                               reason=reason, reward=reward, score=score,
                               following=following, next_best=next_best,
                               before=before, after=[row.copy() for row in table]))
            position = following
    return frames


def experiment(discounts=(("immediate", 0), ("future", DISCOUNT))):
    result = {}
    for method, discount in discounts:
        # 兩台機器人用同一串亂數，差別只來自估計方法。
        rng = random.Random(SEED)
        table = new_table()
        training = walk(table, discount, EPISODES, True, rng)
        result[method] = dict(discount=discount, learn=training,
                              demo=walk(table, discount, 1, False, rng))
    return result


if __name__ == "__main__":
    OUTPUT.write_text(json.dumps(experiment(), indent=1) + "\n", encoding="utf-8")
