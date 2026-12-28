"""逐步核對重播資料，再用手算的數字確認兩台機器人各走哪條路。"""
import json

from main import (CLIFF, DISCOUNT, FIELDS, OUTPUT, REWARDS, SEED, SLIPS, START, STEP_SIZE,
                  exact, experiment, move, new_table, update_value)

data = json.loads(OUTPUT.read_text(encoding="utf-8"))
assert data == json.loads(json.dumps(dict(fields=FIELDS, discount=DISCOUNT, **experiment())))
NEAR = ["up", "right", "right", "down"]
FAR = ["up", "up", "right", "right", "down", "down"]


def best_path(table):
    """不滑倒的話，照表上最高分會走哪條路。"""
    cell, path = START, []
    while cell not in REWARDS and len(path) < 12:
        row = table[cell[0]][cell[1]]
        path.append(max(row, key=row.get))
        cell = move(cell, path[-1])
    return path


steps = 0
for name, model in data.items():
    if name in ("fields", "discount"):
        continue
    table = new_table()
    for mode, slip in (("learn", model["slip"]), ("demo", SLIPS["icy"])):
        cell, episode = START, 0
        for frame in model[mode]:
            steps += 1
            item = dict(zip(FIELDS, frame))
            # 每一局從起點出發，下一步接在上一步實際走到的位置。
            if item["episode"] != episode:
                cell, episode = START, item["episode"]
            assert (item["row"], item["column"]) == cell
            row = table[cell[0]][cell[1]]
            best = [direction for direction, value in row.items() if value == max(row.values())]
            # 理由要和表上的估計對得起來。
            if item["reason"] == "best":
                assert item["direction"] == best[0] and (mode == "demo" or len(best) == 1)
            elif item["reason"] == "tie":
                assert item["direction"] in best and len(best) > 1
            else:
                assert item["reason"] == "explore" and mode == "learn"
            # 滑倒時機器人往下滑一格。地面不滑的甲和站在起點的機器人都不會滑。
            following = (item["next_row"], item["next_column"])
            wanted = move(cell, item["direction"])
            assert following == (move(cell, "down") if item["slipped"] else wanted)
            assert not item["slipped"] or (slip and cell != START and following != wanted)
            assert item["reward"] == REWARDS.get(following, 0)
            next_best = None if following in REWARDS else max(table[following[0]][following[1]].values())
            assert item["next_best"] == next_best and item["old"] == row[item["direction"]]
            # 練習時只把選的那一格往目標修正一成，測試時整張表不變。
            target = item["reward"] + (0 if next_best is None else DISCOUNT * next_best)
            expected = round(item["old"] + STEP_SIZE * (target - item["old"]), 2) if mode == "learn" else item["old"]
            assert item["new"] == expected
            row[item["direction"]] = item["new"]
            cell = following
        assert table == model["table"]

dry, icy = data["dry"], data["icy"]
# 兩台機器人的第一步都探索到起點往右，掉下懸崖扣 10 分，表上只記 -1 分。
assert update_value(0, -10, None, DISCOUNT, STEP_SIZE) == -1
for model in (dry, icy):
    assert model["learn"][0][:4] == [1, 2, 0, "right"] and model["learn"][0][8:] == [-10, None, 0, -1.0]
# 地面不滑時，中1 往右值 0.9 × 0.9 × 10 = 8.1 分，往上值 0.9 的四次方 × 10 = 6.56 分。
assert exact(0)[1][0]["right"] == 8.1 and exact(0)[1][0]["up"] == round(0.9 ** 4 * 10, 2) == 6.56
# 冰面有 30% 機率滑倒時，中2 往右平均值 0.7 × 9 + 0.3 × (-10) = 3.3 分。
assert exact(0.3)[1][1]["right"] == round(0.7 * 9 + 0.3 * -10, 2) == 3.3
assert exact(0.3)[1][0] == {"up": 4.44, "down": 3.59, "right": 3.16}
# 甲學會緊貼懸崖的近路，乙學會多走兩步的遠路。
assert best_path(dry["table"]) == NEAR and best_path(icy["table"]) == FAR
assert (dry["table"][1][0]["right"], dry["table"][1][0]["up"]) == (7.98, 5.88)
assert (icy["table"][1][0]["right"], icy["table"][1][0]["up"]) == (2.81, 4.23)
# 乙第一次滑下懸崖是第 4 局第 11 步：想從中2 往右，卻往下滑。
slip_falls = [index for index, frame in enumerate(icy["learn"]) if frame[5] and frame[8] == -10]
assert icy["learn"][slip_falls[0]] == [4, 1, 1, "right", "tie", 1, 2, 1, -10, None, 0.0, -1.0]
assert sum(frame[0] == 4 for frame in icy["learn"][:slip_falls[0] + 1]) == 11
# 筆記第 5、6 節引用的數字：乙選了 161 次「中2 往右」，46 次滑下懸崖。
# 最後 100 次更新在 -1.27 到 7.34 分之間晃動，平均 2.98 分，結束時停在 3.3 分。
visits = [frame for frame in icy["learn"] if frame[1:4] == [1, 1, "right"]]
recent = [frame[11] for frame in visits[-100:]]
assert (len(visits), sum(frame[5] for frame in visits)) == (161, 46)
assert (min(recent), max(recent), round(sum(recent) / 100, 2), recent[-1]) == (-1.27, 7.34, 2.98, 3.3)
# 筆記第 6 節的手算例子：沒滑倒、沒滑倒、滑倒、沒滑倒、沒滑倒。
value, history = 0, []
for reward, next_best in ((0, 10), (0, 10), (-10, None), (0, 10), (0, 10)):
    value = update_value(value, reward, next_best, DISCOUNT, STEP_SIZE)
    history.append(value)
assert history == [0.9, 1.71, 0.54, 1.39, 2.15]
# 乙練習時實際滑倒的比例要接近 30%。
chances = [frame[5] for frame in icy["learn"] if (frame[1], frame[2]) != START and frame[3] != "down"]
assert abs(sum(chances) / len(chances) - 0.3) < 0.03 and not any(frame[5] for frame in dry["learn"])
# 兩張表都在冰面上測試 1000 局：甲掉下懸崖 301 局，乙掉下 98 局。
assert dry["test"] == dict(episodes=1000, falls=301, treasures=699, average=3.98)
assert icy["test"] == dict(episodes=1000, falls=98, treasures=902, average=8.04)
# 練習頁只重播前 20 局，這 20 局裡甲掉下 8 局，乙掉下 4 局。
assert [sum(frame[8] < 0 for frame in model["demo"]) for model in (dry, icy)] == [8, 4]
# 步長改成 1 時，「中3 往下」學到 10 分以後，「中2 往右」只會記 9 分或 -10 分。
jumpy = experiment(SEED, 1, {"icy": SLIPS["icy"]})["icy"]["learn"]
learned = next(index for index, frame in enumerate(jumpy) if frame[1:4] == [1, 2, "down"])
assert {frame[11] for frame in jumpy[learned:] if frame[1:4] == [1, 1, "right"]} == {9.0, -10.0}
# 換 200 個亂數種子重練，統計有幾個種子學出同樣的兩條路。
near = far = 0
for seed in range(200):
    result = experiment(seed)
    near += best_path(result["dry"]["table"]) == NEAR
    far += best_path(result["icy"]["table"]) == FAR
assert (near, far) == (198, 162)
print(f"兩台機器人的 {steps} 步都通過核對。甲練習 {len(dry['learn'])} 步，乙練習 {len(icy['learn'])} 步。")
print(f"200 個亂數種子裡，甲有 {near} 個走近路，乙有 {far} 個繞遠路。")
