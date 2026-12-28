"""逐步核對重播資料，再確認筆記引用的數字：丁照抄後全部跳過，戊自己學時成功率上下跳。"""
import importlib.util
import json
import random

from main import (ACTIONS, CHECKPOINTS, DISCOUNT, EPISODES, EPOCHS, FIELDS, KINKS, OUTPUT, SEED, START, TABLE,
                  TEST_EVERY, TESTS, TOO_CLOSE, build, create_network, estimate, move, weights)

data = json.loads(OUTPUT.read_text(encoding="utf-8"))
assert data == json.loads(json.dumps(build()))

# 遊戲規則要和第 18A 題完全相同。兩個檔案都叫 main.py，所以用另一個名字載入第 18A 題。
spec = importlib.util.spec_from_file_location("jump_table", TABLE.with_name("main.py"))
jump_table = importlib.util.module_from_spec(spec)
spec.loader.exec_module(jump_table)
for distance in range(TOO_CLOSE, START[1]):
    for action in ACTIONS:
        assert move(distance, action) == jump_table.move(distance, action)
previous = json.loads(TABLE.read_text(encoding="utf-8"))
assert data["table"] == previous["fine"]["table"] and data["table_curves"] == previous["curves"]

COUNT = len(KINKS)


def forward(values, distance):
    """照網頁的算法，用四捨五入後的 50 個參數算出 [繼續跑, 跳]。"""
    meters = distance / 100
    hidden = [max(0, values[index] * meters + values[COUNT + index]) for index in range(COUNT)]
    return [sum(values[(2 + output) * COUNT + index] * hidden[index] for index in range(COUNT)) + values[4 * COUNT + output]
            for output in range(len(ACTIONS))]


def handover(values):
    """從近到遠看，回傳網路第一次改選繼續跑的距離（公分）。"""
    for distance in range(TOO_CLOSE, START[1]):
        run, jump = forward(values, distance)
        if jump <= run:
            return distance
    return START[1]


# 網路有 12 + 12 + 24 + 2 = 50 個參數。一開始輸出層都是 0，所以每個距離都估 0 分。
assert len(data["initial"]) == 50 and data["initial"] == weights(create_network())
assert all(value == [0, 0] for value in estimate(create_network(), range(TOO_CLOSE, START[1])))
assert 2.5 not in KINKS and KINKS[0] == 1.2 and KINKS[-1] == 5.6

# 丁：照抄乙的分數表。平均誤差一路變小，測試從 0 局進步到 1000 局。
copy = data["copy"]
epochs = [frame["epoch"] for frame in copy["frames"]]
assert epochs == [*range(51), *range(60, EPOCHS + 1, 10)] and copy["frames"][0]["weights"] == data["initial"]
by_epoch = {frame["epoch"]: frame for frame in copy["frames"]}
assert [by_epoch[epoch]["loss"] for epoch in (0, 100, 300, 500, 1000)] == [44.61, 25.43, 13.45, 5.68, 3.31]
assert [by_epoch[epoch]["clears"] for epoch in (0, 50, 100, 300, 400, 1000)] == [0, 47, 473, 972, 1000, 1000]
assert [handover(by_epoch[epoch]["weights"]) for epoch in (0, 50, 100, 300, 400, 1000)] == [150, 155, 196, 247, 250, 250]
first_full = next(frame["epoch"] for frame in copy["frames"] if frame["clears"] == TESTS)
assert first_full == 330 and all(frame["clears"] == TESTS for frame in copy["frames"] if frame["epoch"] >= 330)
assert copy["weights"] == by_epoch[EPOCHS]["weights"]
# 筆記的例子：2.23 公尺表上記著繼續跑 −7.18、跳 8.96；2.94 公尺記著繼續跑 8.02、跳 −7.55。
assert data["table"][223 // 50] == {"run": -7.18, "jump": 8.96} and data["table"][294 // 50] == {"run": 8.02, "jump": -7.55}
assert [round(value, 2) for value in forward(copy["weights"], 223)] == [-6.58, 8.97]
assert [round(value, 2) for value in forward(copy["weights"], 294)] == [8.04, -7.76]
assert copy["test"] == dict(episodes=1000, clears=1000, hits=0, average=9.0)
# 丁對到一半時，2.23 公尺的估計還離答案很遠。
assert [round(value, 2) for value in forward(by_epoch[100]["weights"], 223)] == [1.52, 0.88]
assert [round(value, 2) for value in forward(by_epoch[300]["weights"], 223)] == [-0.24, 3.02]
assert [round(value, 2) for value in forward(by_epoch[330]["weights"], 223)] == [-0.93, 3.5] and by_epoch[330]["loss"] == 11.09
assert handover(by_epoch[330]["weights"]) == 250 and [round(value, 2) for value in forward(copy["weights"], 224)] == [-6.5, 8.88]
# 表上的分數在 2.5 公尺直接從 8.96 掉到 −7.55。丁的網路用一段斜坡接起來，兩條線在 2.49 和 2.50 公尺之間交叉。
near = {distance: [round(value, 2) for value in forward(copy["weights"], distance)] for distance in (240, 249, 250, 260)}
assert near == {240: [-2.25, 3.66], 249: [0.18, 0.66], 250: [0.45, 0.33], 260: [3.16, -3.01]}

# 戊：自己玩、自己學。逐步核對每一步的距離、獎勵、目標和更新前後的估計。
play = data["self"]
steps = mismatched = 0
before, distance, episode, ended = data["initial"], None, 0, True
for frame, after in zip(play["learn"], play["snapshots"], strict=True):
    steps += 1
    item = dict(zip(FIELDS, frame))
    if item["episode"] != episode:
        assert ended and START[0] <= item["distance"] < START[1]
        distance, episode = item["distance"], item["episode"]
    assert item["distance"] == distance >= TOO_CLOSE
    values = forward(before, distance)
    index = ACTIONS.index(item["action"])
    # 理由要和網路的估計對得起來。兩個動作一樣高只會發生在網路還沒更新過的時候。
    if item["reason"] == "best":
        assert item["action"] == ACTIONS[values[1] > values[0]] or abs(values[1] - values[0]) < 1e-3
    elif item["reason"] == "tie":
        assert abs(values[1] - values[0]) < 1e-3
    else:
        assert item["reason"] == "explore"
    assert (item["next_distance"], item["reward"], item["outcome"]) == move(distance, item["action"])
    ended = item["outcome"] is not None
    # 網頁用四捨五入到小數第五位的參數重算，和訓練當下的估計最多差在小數第二位的進位。
    assert abs(values[index] - item["old"]) < 0.006 and abs(forward(after, distance)[index] - item["new"]) < 0.006
    mismatched += round(values[index], 2) != item["old"] or round(forward(after, distance)[index], 2) != item["new"]
    if ended:
        assert item["next_best"] is None
    else:
        assert abs(max(forward(before, item["next_distance"])) - item["next_best"]) < 0.006
    before, distance = after, item["next_distance"]
# 1210 步裡有 5 步，網頁重算的估計和訓練當下差 0.01。所以網頁顯示這一步改的那一格時，直接用訓練當下記下的數字。
assert ended and episode == EPISODES and before == play["weights"] and mismatched == 5

# 戊的第 1 局和第 18A 題一樣從 5.23 公尺出發，在 2.23 公尺起跳，跳過。目標是 9 分，網路只從 −0.05 改到 −0.04。
assert play["learn"][:3] == [[1, 523, "jump", "explore", 323, -1, None, 0.0, 0.0, -0.23],
                             [1, 323, "run", "best", 223, 0, None, 0.0, 0.0, 0.0],
                             [1, 223, "jump", "explore", 23, 9, "clear", None, -0.05, -0.04]]
# 第 1 局第 1 步只在 5.23 公尺跳了一次，附近的 4.73、5.73 公尺和遠處的 2.23 公尺，「跳」的估計都跟著變。
assert [round(forward(data["initial"], distance)[1], 2) for distance in (223, 473, 523, 573)] == [0, 0, 0, 0]
assert [round(forward(play["snapshots"][0], distance)[1], 2) for distance in (223, 473, 523, 573)] == [-0.03, -0.18, -0.23, -0.29]

# 戊每練習 10 局測試一次。成功率在 29.1% 到 98.9% 之間跳，練完 300 局是 87.6%。
progress = play["progress"]
assert len(progress) == EPISODES // TEST_EVERY and (min(progress), max(progress), progress[-1]) == (291, 989, 876)
assert progress.index(291) == 13 and progress.index(989) == 28
assert play["test"] == dict(episodes=1000, clears=876, hits=124, average=6.52)
# 成功率跟著「網路在幾公尺改選繼續跑」走。正確答案是 2.5 公尺。
last = {frame[0]: index for index, frame in enumerate(play["learn"])}
points = [handover(play["snapshots"][last[count]]) for count in range(TEST_EVERY, EPISODES + 1, TEST_EVERY)]
assert (min(points), max(points), points[13], points[28], points[-1]) == (237, 321, 321, 251, 261)
assert sum(point > 250 for point in points) == 29
assert [points[index] for index in (0, 1, 13, 14, 28, 29)] == [266, 237, 321, 256, 251, 261]
# 同一步，第 18A 題的乙只把「5 到 5.5 公尺」的「跳」從 0 改成 −0.1，表上其他格都不變。
assert previous["fine"]["learn"][0] == [1, 523, "jump", "explore", 323, -1, None, 0, 0, -0.1]
# 第 5 局第 4 步，戊在 2.96 公尺太早跳。這一次調整就把改選繼續跑的距離從 2.49 拉到 2.24 公尺。
assert play["learn"][20] == [5, 296, "jump", "explore", 96, -11, "hit", None, -0.01, -0.04]
assert handover(play["snapshots"][19]) == 249 and handover(play["snapshots"][20]) == 224
# 戊練完 300 局，在 2.61 公尺才改選繼續跑。起始距離的小數是 .50 到 .60 的局，會在 2.50 到 2.60 公尺太早跳。
# 測試的 1000 個起始距離裡，這樣的局有 124 局，剛好就是戊撞上的局數。
starts = random.Random(SEED + 1)
assert sum(50 <= starts.randrange(*START) % 100 < 61 for _ in range(TESTS)) == play["test"]["hits"] == 124
assert [round(value, 2) for value in forward(play["weights"], 223)] == [-0.41, 1.71]

# 換 20 個亂數種子：戊練到 3000 局平均 96.3%，最差的種子 86.7%。乙的分數表 30 局就 100%。
assert play["curves"] == dict(average=[75.7, 75.1, 77.5, 91.0, 96.3], lowest=[47.2, 40.6, 49.3, 79.9, 86.7],
                              highest=[97.9, 99.2, 91.8, 100.0, 100.0])
assert len(CHECKPOINTS) == 5 and data["table_curves"]["fine"] == [100.0] * 5
assert data["table_tests"]["coarse"]["clears"] == 503 and data["table_tests"]["fine"]["clears"] == 1000

# 測試重播：前 20 局的每一步都照網路的估計選最高分的動作。
for model in (copy, play):
    distance, episode, ended = None, 0, True
    for frame in model["demo"]:
        steps += 1
        item = dict(zip(FIELDS, frame))
        if item["episode"] != episode:
            assert ended
            distance, episode = item["distance"], item["episode"]
        values = forward(model["weights"], distance)
        assert item["distance"] == distance and item["reason"] == "best" and item["action"] == ACTIONS[values[1] > values[0]]
        assert (item["next_distance"], item["reward"], item["outcome"]) == move(distance, item["action"])
        assert round(values[ACTIONS.index(item["action"])], 2) == item["old"] == item["new"]
        ended, distance = item["outcome"] is not None, item["next_distance"]
    assert ended and episode == 20

print(f"丁的 {len(copy['frames'])} 個畫面和戊的 {len(play['learn'])} 步都通過核對，連同測試重播共 {steps} 步。")
print(f"戊每 10 局測一次，跳過 {min(progress)} 到 {max(progress)} 局；網路改選繼續跑的距離在 {min(points) / 100} 到 {max(points) / 100} 公尺之間。")
