"""逐步核對重播資料，再確認筆記引用的數字：丁照抄後全部跳過，戊自己學時成功率上下跳，己多看幾筆以後比較穩，庚先存 40 筆再學。"""
import importlib.util
import json
import random

from main import (ACTIONS, BATCH, CHECKPOINTS, DISCOUNT, EPISODES, EPOCHS, FIELDS, KINKS, OUTPUT, SEED, START, TABLE,
                  TEST_EVERY, TESTS, TOO_CLOSE, WARMUP, build, create_network, estimate, move, weights)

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
# Adam 補充筆記用前兩輪對照「跳」的輸出偏差值、第一顆 ReLU 的斜率和畫面上的估分。
first_rounds = copy["frames"][:3]
assert [frame["loss"] for frame in first_rounds] == [44.61, 43.47, 42.33]
assert [frame["weights"][-1] for frame in first_rounds] == [0, 0.01, 0.01999]
assert [frame["weights"][0] for frame in first_rounds] == [1, 1, 1.00744]
assert [round(forward(frame["weights"], 223)[1], 2) for frame in first_rounds] == [0, 0.03, 0.06]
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

# 戊和己：自己玩、自己學。逐步核對每一步的距離、獎勵、目標和更新前後的估計。
def walk(model, warmup=0):
    """回傳 (走了幾步, 有幾步網頁重算的估計和訓練當下差 0.01)。己和庚另外核對每一步抽到的那幾筆。"""
    count = mismatched = 0
    before, distance, episode, ended = data["initial"], None, 0, True
    batches = model.get("batches") or [None] * len(model["learn"])
    for frame, after, batch in zip(model["learn"], model["snapshots"], batches, strict=True):
        count += 1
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
        if batch is not None and count < warmup:
            # 庚還沒存夠：不抽、不調整，網路的參數和估計都不變。
            assert batch == [] and after == before and item["old"] == item["new"] == 0 and item["reason"] in ("tie", "explore")
        elif batch is not None:
            # 抽到的每一筆都是已經存下來的步數，不重複。存不到 5 筆時全部拿來用。
            picked = [entry[0] for entry in batch]
            assert picked == sorted(set(picked)) and picked[-1] <= count and len(picked) == min(BATCH, count)
            for step, old, best, new in batch:
                past = dict(zip(FIELDS, model["learn"][step - 1]))
                column = ACTIONS.index(past["action"])
                # 目標用現在的網路重新算：調整前的估計、下一個距離的最高估計、調整後的估計都要對得起來。
                assert abs(forward(before, past["distance"])[column] - old) < 0.006
                assert abs(forward(after, past["distance"])[column] - new) < 0.006
                if past["outcome"] is None:
                    assert abs(max(forward(before, past["next_distance"])) - best) < 0.006
                else:
                    assert best is None
        before, distance = after, item["next_distance"]
    assert ended and episode == EPISODES and before == model["weights"]
    return count, mismatched


play, recall, patient = data["self"], data["memory"], data["warm"]
walked = {name: walk(model, warmup) for name, model, warmup in (("self", play, 0), ("memory", recall, 0), ("warm", patient, WARMUP))}
steps = sum(count for count, _ in walked.values())
# 戊的 1210 步裡有 5 步，網頁重算的估計和訓練當下差 0.01。所以網頁顯示這一步的估計時，直接用訓練當下記下的數字。
assert walked["self"] == (1210, 5)
# 己的 1171 步裡有 8 步差 0.01，網頁同樣直接用訓練當下記下的數字。
assert walked["memory"] == (1171, 8)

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

# 己：和戊同一個亂數種子，所以第 1 局第 1 步一樣從 5.23 公尺出發、探索到跳。
assert recall["learn"][0] == play["learn"][0] and recall["snapshots"][0] == play["snapshots"][0]
assert [frame[:6] for frame in recall["learn"][:5]] == [[1, 523, "jump", "explore", 323, -1], [1, 323, "run", "best", 223, 0],
                                                        [1, 223, "jump", "explore", 23, 9], [2, 580, "run", "best", 480, 0],
                                                        [2, 480, "run", "best", 380, 0]]
# 己走前 5 步，每一步都抽到第 1 步那筆經驗（5.23 公尺選跳，目標 −1 分），估計一路從 0 靠近 −1。戊只用它一次。
assert [batch[0] for batch in recall["batches"][:5]] == [[1, 0.0, 0.0, -0.23], [1, -0.23, 0.0, -0.45], [1, -0.45, 0.0, -0.6],
                                                        [1, -0.6, 0.0, -0.72], [1, -0.72, 0.0, -0.81]]
assert recall["batches"][4] == [[1, -0.72, 0.0, -0.81], [2, 0.0, 0.0, 0.0], [3, -0.05, None, -0.04], [4, 0.0, 0.0, 0.0], [5, 0.0, 0.0, 0.0]]
assert sum(any(entry[0] == 1 for entry in batch) for batch in recall["batches"]) == 37
# 同一個距離很少重複出現：己走 1171 步，出現過 405 種距離，每一步平均只找得到 1.36 筆同距離的舊經驗。
visited = [frame[1] for frame in recall["learn"]]
earlier = [visited[:step].count(distance) for step, distance in enumerate(visited)]
assert (len(visited), len(set(visited)), round(sum(earlier) / len(earlier), 2)) == (1171, 405, 1.36)
# 己練完 300 局跳過 913 局。己在 2.58 公尺才改選繼續跑，起始距離的小數是 .50 到 .57 的 87 局會太早跳。
assert recall["test"] == dict(episodes=1000, clears=913, hits=87, average=7.26) and handover(recall["weights"]) == 258
starts = random.Random(SEED + 1)
assert sum(50 <= starts.randrange(*START) % 100 < 58 for _ in range(TESTS)) == 87
# 己的 30 次測試：最低 43.3%（練完第 30 局），最高 98.9%（練完第 200 局）。
later = recall["progress"]
assert (min(later), max(later), later.index(433), later.index(989)) == (433, 989, 2, 19)
# 後半段（第 160 到 300 局）的 15 次測試：戊最低 583 局、平均 79.2%，己最低 815 局、平均 90.1%。
assert (min(progress[15:]), round(sum(progress[15:]) / 150, 1)) == (583, 79.2)
assert (min(later[15:]), round(sum(later[15:]) / 150, 1)) == (815, 90.1)
assert (round(sum(progress) / 300, 1), round(sum(later) / 300, 1)) == (77.0, 82.9)
# 後半段，戊的界線在 2.51 到 2.89 公尺之間，己的界線在 2.40 到 2.66 公尺之間。
final = {frame[0]: index for index, frame in enumerate(recall["learn"])}
marks = [handover(recall["snapshots"][final[count]]) for count in range(TEST_EVERY, EPISODES + 1, TEST_EVERY)]
assert (min(points[15:]), max(points[15:])) == (251, 289) and (min(marks[15:]), max(marks[15:])) == (240, 266)
assert (min(marks), max(marks)) == (233, 308)
# 換 20 個亂數種子：己練完 300 局平均 89.2%，比戊的 77.5% 高。己前 30 局反而比較慢，而且最差的種子還是很差。
assert recall["curves"] == dict(average=[61.5, 70.8, 89.2, 96.5, 97.7], lowest=[21.4, 49.8, 29.2, 86.9, 92.5],
                                highest=[99.1, 94.9, 98.3, 100.0, 100.0])

# 庚：和己一樣，但是前 39 步只存不學。第 40 步在第 12 局，庚存夠 40 筆，第一次調整網路。
assert walked["warm"] == (1128, 11)
assert all(batch == [] for batch in patient["batches"][:WARMUP - 1]) and len(patient["batches"][WARMUP - 1]) == BATCH
assert all(shot == data["initial"] for shot in patient["snapshots"][:WARMUP - 1]) and patient["learn"][WARMUP - 1][0] == 12
# 庚還沒學的時候等於隨機亂按，前 40 步跳了 21 次。己從第 1 步就開始學，前 40 步只跳 12 次。
assert [sum(frame[2] == "jump" for frame in model["learn"][:WARMUP]) for model in (patient, recall)] == [21, 12]
# 庚前兩次測試幾乎全撞（0 局、47 局），因為那時才剛開始學。最後兩次測試都是 1000 局。
waited = patient["progress"]
assert waited[:4] == [0, 47, 503, 963] and waited[-2:] == [1000, 1000]
assert (min(waited[15:]), round(sum(waited[15:]) / 150, 1), round(sum(waited) / 300, 1)) == (719, 89.1, 74.7)
# 庚練完 300 局，剛好在 2.50 公尺改選繼續跑，測試 1000 局全部跳過。
# 可是庚在 5.15 公尺以外也選跳，起始距離在 5.15 公尺以上的 854 局一出發就多跳一次，各扣 1 分。
# 平均是 9 − 854 ÷ 1000 = 8.146，四捨五入成 8.15 分。
assert patient["test"] == dict(episodes=1000, clears=1000, hits=0, average=8.15) and handover(patient["weights"]) == 250
far = [distance for distance in range(TOO_CLOSE, START[1]) if forward(patient["weights"], distance)[1] > forward(patient["weights"], distance)[0]]
assert far == [*range(150, 250), *range(515, 600)]
starts = random.Random(SEED + 1)
assert sum(starts.randrange(*START) >= 515 for _ in range(TESTS)) == 854
# 後半段，庚的界線在 2.44 到 2.75 公尺之間，沒有比己的 2.40 到 2.66 公尺穩。
ends = {frame[0]: index for index, frame in enumerate(patient["learn"])}
spots = [handover(patient["snapshots"][ends[count]]) for count in range(TEST_EVERY, EPISODES + 1, TEST_EVERY)]
assert (min(spots[15:]), max(spots[15:])) == (244, 275)
# 換 20 個亂數種子：庚練完 30 局平均 64.4%，沒有比己的 61.5% 快多少，還是輸給戊的 75.7%。
# 庚練完 300 局平均 92%，比己的 89.2% 高一點。最差的種子從己的 29.2% 變成 75.7%。
assert patient["curves"] == dict(average=[64.4, 69.9, 92.0, 97.3, 97.8], lowest=[5.1, 42.3, 75.7, 92.4, 94.5],
                                 highest=[100.0, 93.2, 100.0, 100.0, 100.0])

# 測試重播：前 20 局的每一步都照網路的估計選最高分的動作。
for model in (copy, play, recall, patient):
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
        # 網頁重算的估計最多和訓練當下差 0.01，所以網頁顯示選的那個動作時，直接用訓練當下記下的數字。
        assert abs(values[ACTIONS.index(item["action"])] - item["old"]) < 0.006 and item["old"] == item["new"]
        ended, distance = item["outcome"] is not None, item["next_distance"]
    assert ended and episode == 20

print(f"丁的 {len(copy['frames'])} 個畫面、戊的 {len(play['learn'])} 步、己的 {len(recall['learn'])} 步和庚的 {len(patient['learn'])} 步都通過核對，連同測試重播共 {steps} 步。")
print(f"戊每 10 局測一次，跳過 {min(progress)} 到 {max(progress)} 局；網路改選繼續跑的距離在 {min(points) / 100} 到 {max(points) / 100} 公尺之間。")
