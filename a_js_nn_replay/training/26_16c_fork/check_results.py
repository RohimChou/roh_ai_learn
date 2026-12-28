"""逐步核對重播資料，並用手算的關鍵步驟確認兩台機器人各走哪條路。"""
import json

from main import MOVES, OUTPUT, experiment, update_value

data = json.loads(OUTPUT.read_text(encoding="utf-8"))
assert data == experiment()
assert update_value(2, 1, 10, 0.9, 0.5) == 6
assert update_value(2.8, 1, 11, 0.9, 1) == 10.9


def path(frames, episode):
    return [frame["direction"] for frame in frames if frame["episode"] == episode]


def table(up, start_right, second_left, second_right, third_left, third_right):
    return [{"up": up, "right": start_right}, {"left": second_left, "right": second_right},
            {"left": third_left, "right": third_right}]


steps = 0
for model in data.values():
    discount = model["discount"]
    previous = table(0, 0, 0, 0, 0, 0)
    for mode in ("learn", "demo"):
        position = 0
        for frame in model[mode]:
            steps += 1
            row = frame["before"][frame["position"]]
            following, reward = MOVES[frame["position"]][frame["direction"]]
            # 每一局從起點出發，下一步接在上一步走到的位置。
            assert frame["position"] == position and frame["before"] == previous
            assert (frame["following"], frame["reward"]) == (following, reward)
            best = [direction for direction, value in row.items() if value == max(row.values())]
            # 理由要和表上的估計對得起來。
            if frame["reason"] == "best":
                assert frame["direction"] == best[0] and (mode == "demo" or len(best) == 1)
            elif frame["reason"] == "tie":
                assert frame["direction"] in best and len(best) > 1
            else:
                assert frame["reason"] == "explore" and mode == "learn"
            next_best = None if following is None else max(frame["before"][following].values())
            assert frame["next_best"] == next_best
            # 學習時只改剛走的那一格，展示時整張表不變。
            expected = [row.copy() for row in frame["before"]]
            if mode == "learn":
                target = reward + (0 if next_best is None else discount * next_best)
                expected[frame["position"]][frame["direction"]] = round(target, 6)
            assert frame["after"] == expected
            previous = frame["after"]
            position = 0 if following is None else following

future, immediate = data["future"], data["immediate"]


def after(model, episode):
    return [frame for frame in model["learn"] if frame["episode"] == episode][-1]["after"]


# 乙三次走到大寶藏，每一趟都往右拿 1、2、10 分，共 13 分。
for episode in (2, 9, 16):
    assert path(future["learn"], episode) == ["right"] * 3
    assert [frame["reward"] for frame in future["learn"] if frame["episode"] == episode] == [1, 2, 10]
# 乙每走一趟，「起點往右」就多算進後面一步的分數：1 → 1 + 0.9 × 2 → 1 + 0.9 × 2 + 0.81 × 10。
assert after(future, 1) == table(4, 0, 0, 0, 0, 0)
assert after(future, 2) == table(4, 1, 0, 2, 0, 10)
assert after(future, 9) == table(4, 2.8, 0, 11, 0, 10)
assert after(future, 16) == table(4, 10.9, 0, 11, 0, 10)
assert round(1 + 0.9 * 2 + 0.9 * 0.9 * 10, 6) == 10.9
# 乙的表只在這七步改變，筆記照這個順序說明。
assert [(frame["episode"], frame["position"]) for frame in future["learn"] if frame["before"] != frame["after"]] == [
    (1, 0), (2, 0), (2, 1), (2, 2), (9, 0), (9, 1), (16, 0)]
# 第 17 局起，乙不靠探索也會往右走，整局實拿 13 分。
for episode in range(17, 21):
    frames = [frame for frame in future["learn"] if frame["episode"] == episode]
    assert [frame["reason"] for frame in frames] == ["best"] * 3
    assert frames[-1]["score"] == 13
# 甲也走到三次大寶藏，但只寫下每一步實拿的分數，起點往右一直記著 1 分。
assert [frame["episode"] for frame in immediate["learn"] if frame["reward"] == 10] == [2, 9, 16]
assert after(immediate, 2) == after(immediate, 20) == table(4, 1, 0, 2, 0, 10)
# 展示時甲往上拿 4 分，乙往右拿 13 分。
assert path(immediate["demo"], 1) == ["up"] and immediate["demo"][-1]["score"] == 4
assert path(future["demo"], 1) == ["right"] * 3 and future["demo"][-1]["score"] == 13
# 若每晚一步打三折，往右的路折算到起點只剩 2.5 分，機器人會改選 4 分的小寶藏。
third = experiment((("third", 0.3),))["third"]
assert update_value(0, 1, update_value(0, 2, 10, 0.3, 1), 0.3, 1) == 2.5
assert third["learn"][-1]["after"] == table(4, 2.5, 0, 5, 0, 10)
assert path(third["demo"], 1) == ["up"]
print(f"兩台機器人的 {steps} 步都通過核對。甲學習 {len(immediate['learn'])} 步，乙學習 {len(future['learn'])} 步。")
