"""逐步核對重播資料，並用手算的關鍵步驟確認兩台機器人各走哪條路。"""
import json

from main import MOVES, OUTPUT, experiment, update_value

data = json.loads(OUTPUT.read_text(encoding="utf-8"))
assert data == experiment()
assert update_value(2, 1, 10, 0.9, 0.5) == 6
assert update_value(0, 0, 9, 0.9, 1) == 8.1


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


# 乙三次走到大寶藏，依序把 10、9、8.1 分往起點傳。
for episode in (2, 9, 16):
    assert path(future["learn"], episode) == ["right"] * 3
assert after(future, 1) == table(4, 0, 0, 0, 0, 0)
assert after(future, 2) == table(4, 0, 0, 0, 0, 10)
assert after(future, 9) == table(4, 0, 0, 9, 0, 10)
assert after(future, 16) == table(4, 8.1, 0, 9, 0, 10)
# 第 17 局起，乙不靠探索也會往右走。
for episode in range(17, 21):
    frames = [frame for frame in future["learn"] if frame["episode"] == episode]
    assert [frame["reason"] for frame in frames] == ["best"] * 3
    assert frames[-1]["score"] == 10
# 甲拿過兩次大寶藏，起點往右仍然估 0 分。
assert [frame["episode"] for frame in immediate["learn"] if frame["reward"] == 10] == [2, 9]
assert after(immediate, 20) == table(4, 0, 0, 0, 0, 10)
# 展示時甲往上拿 4 分，乙往右拿 10 分。
assert path(immediate["demo"], 1) == ["up"] and immediate["demo"][-1]["score"] == 4
assert path(future["demo"], 1) == ["right"] * 3 and future["demo"][-1]["score"] == 10
# 若每晚一步打五折，大寶藏折算到起點只剩 2.5 分，機器人會改選 4 分的小寶藏。
half = experiment((("half", 0.5),))["half"]
assert update_value(0, 0, update_value(0, 0, 10, 0.5, 1), 0.5, 1) == 2.5
assert half["learn"][-1]["after"] == table(4, 2.5, 0, 5, 0, 10)
assert path(half["demo"], 1) == ["up"]
print(f"兩台機器人的 {steps} 步都通過核對。甲學習 {len(immediate['learn'])} 步，乙學習 {len(future['learn'])} 步。")
