"""沿同一路徑走三局，再凍結兩張表走一局。"""
import json
from pathlib import Path

REWARDS = (0, 0, 10)
DISCOUNT = 0.9
STEP_SIZE = 1
OUTPUT = Path(__file__).with_name("replay.json")


def update_value(old, reward, following, discount, step_size):
    target = reward
    if following is not None:
        target += discount * following
    return old + step_size * (target - old)


def walk(values, discount, episodes, learn):
    frames = []
    for episode in range(1, episodes + 1):
        for position, reward in enumerate(REWARDS):
            # 只讀移動當下的紀錄。抵達終點後沒有下一個動作。
            before = values.copy()
            following = before[position + 1] if position + 1 < len(values) else None
            if learn:
                values[position] = update_value(
                    before[position], reward, following, discount, STEP_SIZE
                )
            frames.append(dict(episode=episode, position=position, reward=reward,
                               following=following, before=before, after=values.copy()))
    return frames


def experiment():
    result = {}
    for method, discount in (("immediate", 0), ("future", DISCOUNT)):
        values = [0] * len(REWARDS)
        training = walk(values, discount, 3, True)
        result[method] = dict(discount=discount, learn=training,
                              demo=walk(values, discount, 1, False))
    return result


if __name__ == "__main__":
    OUTPUT.write_text(json.dumps(experiment(), indent=2) + "\n", encoding="utf-8")
