"""逐步核對重播資料，再確認筆記引用的數字：甲卡在一半、乙全部跳過、丙要練很久。"""
import json
import random

from main import (ACTIONS, CHECKPOINTS, DISCOUNT, EPISODES, FIELDS, OUTPUT, SEED, SHOWN, START, STEP_SIZE,
                  TOO_CLOSE, WIDTHS, build, experiment, move, new_table, play, row_of, update_value)

data = json.loads(OUTPUT.read_text(encoding="utf-8"))
assert data == json.loads(json.dumps(build()))

# 遊戲規則：恐龍在 150 到 249 公分之間起跳才跳得過。
assert move(223, "jump") == (23, 9, "clear")      # 跳過得 10 分，這一跳扣 1 分
assert move(294, "jump") == (94, -11, "hit")      # 太早跳，落地時障礙物太近
assert move(223, "run") == (123, -10, "hit")      # 該跳沒跳
assert move(523, "jump") == (323, -1, None)       # 離得遠時亂跳，只扣這一跳的 1 分
assert move(249, "jump")[2] == "clear" and move(250, "jump")[2] == "hit"
assert move(249, "run")[2] == "hit" and move(250, "run") == (150, 0, None)

steps = 0
for name in SHOWN:
    model, width = data[name], WIDTHS[name]
    table = new_table(width)
    for mode in ("learn", "demo"):
        distance, episode, ended = None, 0, True
        for frame in model[mode]:
            steps += 1
            item = dict(zip(FIELDS, frame))
            # 每一局從 500 到 599 公分之間出發，下一步接在上一步的距離。
            if item["episode"] != episode:
                assert ended and START[0] <= item["distance"] < START[1]
                distance, episode = item["distance"], item["episode"]
            assert item["distance"] == distance and item["distance"] >= TOO_CLOSE
            row = table[row_of(distance, width)]
            best = [action for action in ACTIONS if row[action] == max(row.values())]
            # 理由要和表上的估計對得起來。
            if item["reason"] == "best":
                assert item["action"] == best[0] and (mode == "demo" or len(best) == 1)
            elif item["reason"] == "tie":
                assert item["action"] in best and len(best) > 1
            else:
                assert item["reason"] == "explore" and mode == "learn"
            assert (item["next_distance"], item["reward"], item["outcome"]) == move(distance, item["action"])
            ended = item["outcome"] is not None
            next_best = None if ended else max(table[row_of(item["next_distance"], width)].values())
            assert item["next_best"] == next_best and item["old"] == row[item["action"]]
            # 練習時只把選的那一格往目標修正一成，測試時整張表不變。
            target = item["reward"] + (0 if next_best is None else DISCOUNT * next_best)
            expected = round(item["old"] + STEP_SIZE * (target - item["old"]), 2) if mode == "learn" else item["old"]
            assert item["new"] == expected
            row[item["action"]] = item["new"]
            distance = item["next_distance"]
        assert ended and table == model["table"]

coarse, fine = data["coarse"], data["fine"]
# 兩台機器人用同一串亂數，前 10 步完全相同。第 1 局從 523 公分出發，在 223 公分起跳，跳過。
assert coarse["learn"][:10] == fine["learn"][:10]
assert coarse["learn"][2] == [1, 223, "jump", "tie", 23, 9, "clear", None, 0, 0.9]

# 甲的「2 到 3 公尺」這一列：選跳 143 次，71 次跳過，72 次撞上。
jumps = [frame for frame in coarse["learn"] if row_of(frame[1], 100) == 2 and frame[2] == "jump"]
assert (len(jumps), sum(frame[6] == "clear" for frame in jumps)) == (143, 71)
assert all((frame[6] == "clear") == (frame[1] < 250) for frame in jumps)
# 第 1 局在 223 公分起跳，跳過，這一格從 0 改成 0.9。第 4 局在 294 公分起跳，撞上，這一格從 0.9 改成 -0.29。
assert jumps[0][:2] == [1, 223] and jumps[0][8:] == [0, 0.9]
assert jumps[1] == [4, 294, "jump", "best", 94, -11, "hit", None, 0.9, -0.29]
assert update_value(0, 9, None, DISCOUNT, STEP_SIZE) == 0.9 and update_value(0.9, -11, None, DISCOUNT, STEP_SIZE) == -0.29
# 這一列選繼續跑 136 次，60 次撞上。
runs = [frame for frame in coarse["learn"] if row_of(frame[1], 100) == 2 and frame[2] == "run"]
assert (len(runs), sum(frame[6] == "hit" for frame in runs)) == (136, 60)
# 手算：這一列一半的距離跳得過。跳平均值 0.5 × 9 + 0.5 × (-11) = -1 分。
# 繼續跑平均值 0.5 × (-10) + 0.5 × 0.9 × 9 = -0.95 分。兩個動作都救不了一半的局。
assert 0.5 * 9 + 0.5 * -11 == -1 and round(0.5 * -10 + 0.5 * 0.9 * 9, 2) == -0.95
assert coarse["table"][2] == {"run": 3.75, "jump": -1.32}

# 筆記第 2 節放的是甲練習完的整張表。
assert coarse["table"][1:] == [{"run": -3.44, "jump": 8.96}, {"run": 3.75, "jump": -1.32}, {"run": 0.77, "jump": -4.84},
                               {"run": -0.06, "jump": -1.28}, {"run": -0.21, "jump": -1.29}]
# 甲的第 4 局第 4 步是在 294 公分起跳的那一步。
assert [frame[1] for frame in coarse["learn"] if frame[0] == 4] == [594, 494, 394, 294]

# 乙把同一段切成兩列：200 到 249 公分選跳，250 到 299 公分選繼續跑。
assert fine["table"][4] == {"run": -7.18, "jump": 8.96} and fine["table"][5] == {"run": 8.02, "jump": -7.55}
for index, row in enumerate(fine["table"]):
    if (index + 1) * 50 > TOO_CLOSE:
        assert max(row, key=row.get) == ("jump" if index * 50 < 250 else "run")
# 乙在這兩列選跳的結果不會互相打架：前一列每次都跳過，後一列每次都撞上。
for index, outcome, times in ((4, "clear", 119), (5, "hit", 11)):
    results = [frame[6] for frame in fine["learn"] if row_of(frame[1], 50) == index and frame[2] == "jump"]
    assert results == [outcome] * times

# 測試 1000 局，兩台機器人遇到同樣的起始距離。甲跳過 503 局，乙跳過 1000 局。
assert coarse["test"] == dict(episodes=1000, clears=503, hits=497, average=-0.44)
assert fine["test"] == dict(episodes=1000, clears=1000, hits=0, average=9.0)
# 甲在「2 到 3 公尺」選繼續跑。起始距離的小數不到 0.5 公尺的局，甲在這一列就撞上。
tests = play(json.loads(json.dumps(coarse["table"])), 100, 1000, False, random.Random(SEED + 1))
starts = {frame[0]: frame[1] for frame in reversed(tests)}
cleared = {frame[0] for frame in tests if frame[6] == "clear"}
assert all((episode in cleared) == (start % 100 >= 50) for episode, start in starts.items())
# 練習頁重播前 20 局測試：甲跳過 8 局，乙跳過 20 局。第 2 局從 505 公分出發，甲撞上、乙跳過。
assert [sum(frame[6] == "clear" for frame in model["demo"]) for model in (coarse, fine)] == [8, 20]
assert [frame for frame in coarse["demo"] if frame[0] == 2][-1][1:7] == [205, "run", "best", 105, -10, "hit"]
assert [frame for frame in fine["demo"] if frame[0] == 2][-1][1:7] == [205, "jump", "best", 5, 9, "clear"]

# 三種切法各換 20 個亂數種子，練習 30、100、300、1000、3000 局後的平均成功率。
assert tuple(data["checkpoints"]) == CHECKPOINTS == (30, 100, 300, 1000, 3000)
assert data["curves"] == dict(coarse=[50.5, 50.2, 49.7, 50.5, 50.0], fine=[100.0] * 5,
                              tiny=[18.3, 50.5, 89.9, 99.9, 100.0])
# 丙每 1 公分一列，用得到的有 450 列。練習 300 局後，還有幾列從來沒去過？
tiny = new_table(1)
visited = {frame[1] for frame in play(tiny, 1, EPISODES, True, random.Random(SEED))}
assert (START[1] - TOO_CLOSE, len(visited)) == (450, 417)
# 丙在 150 到 249 公分這 100 列裡，已經學到「跳比較好」的有幾列？
learned = sum(tiny[distance]["jump"] > tiny[distance]["run"] for distance in range(150, 250))
assert learned == 93

# 換 200 個亂數種子重練，甲的成功率都在一半附近，乙每個種子都全部跳過。
rates = [experiment(seed) for seed in range(200)]
coarse_clears = [result["coarse"]["test"]["clears"] for result in rates]
assert (min(coarse_clears), max(coarse_clears)) == (458, 554)
assert all(result["fine"]["test"]["clears"] == 1000 for result in rates)
print(f"兩台機器人的 {steps} 步都通過核對。甲練習 {len(coarse['learn'])} 步，乙練習 {len(fine['learn'])} 步。")
print(f"200 個亂數種子裡，甲測試 1000 局跳過 {min(coarse_clears)} 到 {max(coarse_clears)} 局，乙每個種子都跳過 1000 局。")
