"""核對遊戲規則和基準實驗，並用 Node.js 確認 Python 版和 JS 版（notes/19_stanford）逐幀相同。"""
import json
import statistics
import subprocess
import sys
from pathlib import Path

import game as rules
import main
import network
from game import Cactus, Game, create_game, score, step

NETWORK_OUTPUT = Path(__file__).resolve().parents[2] / "notes" / "19_stanford" / "network.json"

LEVELS = range(1, 21)
# 每一種玩法都讓兩邊各玩 20 關。亂跳的玩法是為了走到平常不會出現的狀態，例如在空中撞上。
POLICIES = [
    ("never", 0),        # 從不跳
    ("always", 0),       # 一落地就跳
    ("distance", 126),   # 離仙人掌不到 126 像素就跳
    ("distance", 200),   # 不到 200 像素就跳，Stanford 報告第 5.2 節用的數字
    ("frames", 11),      # 估計剩不到 11 幀會碰到就跳
    ("frames", 12),
    ("random", 16),      # 平均每 16 幀亂跳一次
    ("random", 40),
]


def wants_jump(game: Game, policy: str, value: int, random_state: list[int]) -> bool:
    """main.py 的規則之外，檢查時多加「從不跳」和「亂跳」兩種玩法。JS 版在 check_browser_game 的 script 裡"""
    if policy == "never": return False
    if policy == "random":
        random_state[0] = (random_state[0] * 16807) % 2147483647
        return random_state[0] % value == 0
    return main.wants_jump(game, policy, value)


def play(level: int, policy: str, value: int, max_speed: float = rules.MAX_SPEED, trace: list | None = None) -> Game:
    """用指定的玩法玩完一關。有給 trace 就把每一幀的狀態記下來"""
    game = create_game(level, max_speed)
    random_state = [level + 1000]
    while not game.over:
        step(game, wants_jump(game, policy, value, random_state))
        if trace is not None:
            trace.append([
                game.frame, game.speed, game.distance, game.height, game.rise, game.in_air,
                game.jumps, game.passed, game.until_next_cactus, game.over, game.cleared, game.random_state,
                [[cactus.name, cactus.x, cactus.passed] for cactus in game.cacti],
            ])
    return game


def takeoff_range(width: int, height: int, speed: float) -> tuple[int, int]:
    """速度固定時，恐龍離這棵仙人掌幾像素起跳才跳得過？回傳 (最近, 最遠)"""
    acceleration = rules.ACCELERATION
    rules.ACCELERATION = 0   # 只在這個檢查裡把加速關掉
    try:
        clears = []
        for distance in range(0, 700):
            game = Game(level=0, random_state=1, speed=speed, until_next_cactus=10 ** 9)
            cactus = Cactus("測試", width, height, x=rules.DINO_X + rules.DINO_WIDTH + distance)
            game.cacti.append(cactus)
            step(game, True)
            while not game.over and not cactus.passed:
                step(game, False)
            if cactus.passed and not game.over:
                clears.append(distance)
        # 跳得過的距離要連成一段，中間不能有洞
        assert clears == list(range(clears[0], clears[-1] + 1))
        return clears[0], clears[-1]
    finally:
        rules.ACCELERATION = acceleration


def check_rules():
    # 跳一次在空中 41 幀，最高離地 105 像素
    game = create_game(1)
    heights = []
    step(game, True)
    heights.append(game.height)
    while game.in_air:
        step(game, True)   # 在空中再選跳沒有作用
        heights.append(game.height)
    assert len(heights) == 41 and max(heights) == 105 and game.jumps == 1

    # 第 3584 幀（59.7 秒）加到最快，之後不再變快
    game = create_game(1)
    while game.speed < rules.MAX_SPEED:
        step(game, False)
        game.over = False   # 這裡只看速度，撞上也繼續跑
    assert game.frame == 3584 and game.speed == 20

    # 同一個關卡編號，不管玩家怎麼跳，出現的仙人掌都一樣
    def first_cacti(policy, value):
        game, seen, random_state = create_game(7), [], [1]
        while len(seen) < 30:
            step(game, wants_jump(game, policy, value, random_state))
            game.over = False
            if game.cacti and (not seen or game.cacti[-1] is not seen[-1]):
                seen.append(game.cacti[-1])
        return [(cactus.name, cactus.width, cactus.height) for cactus in seen]
    assert first_cacti("never", 0) == first_cacti("random", 16) == first_cacti("frames", 12)

    # 寫在 game.py 和 game.js 註解裡的起跳範圍
    assert takeoff_range(36, 80, 6) == (60, 110)
    assert takeoff_range(36, 80, 20) == (200, 544)
    # 拿掉「巨大的」以後，快慢兩種速度有共同能跳的距離，所以需要它
    others = [takeoff_range(width, height, speed) for _, width, height in rules.CACTI[:3] for speed in (6, 20)]
    assert max(low for low, _ in others) < min(high for _, high in others)

    # 投影片「為什麼有巨大的仙人掌」畫的橫條：每一種仙人掌都跳得過的起跳距離
    def shared_range(kinds, speed):
        ranges = [takeoff_range(width, height, speed) for _, width, height in kinds]
        return max(low for low, _ in ranges), min(high for _, high in ranges)
    assert (shared_range(rules.CACTI[:3], 6), shared_range(rules.CACTI[:3], 20)) == ((30, 122), (100, 640))
    assert (shared_range(rules.CACTI, 6), shared_range(rules.CACTI, 20)) == ((60, 110), (200, 544))
    # 同一條規則「不到 130 像素就跳」：拿掉巨大的仙人掌，測試關卡 20 關全過；加上去，一關都過不了
    def cleared_at_130():
        return sum(main.play(level, "distance", 130).cleared for level in main.TEST_LEVELS)
    every_kind = rules.CACTI
    rules.CACTI = every_kind[:3]
    try:
        assert cleared_at_130() == 20
    finally:
        rules.CACTI = every_kind
    assert cleared_at_130() == 0

    # 幾種玩法玩 20 關的成績
    def results(policy, value):
        games = [play(level, policy, value) for level in LEVELS]
        return sum(score(game) for game in games) / len(games), sum(game.cleared for game in games)
    assert results("frames", 12) == (1658, 20)
    assert results("distance", 126) == (330.15, 0)
    assert results("distance", 200) == (14.75, 0)
    assert results("never", 0) == (14, 0)
    # 固定距離不管挑幾像素，都沒有一關過關，平均分最高的是 126 像素
    by_distance = {distance: results("distance", distance) for distance in range(20, 401, 2)}
    assert all(cleared == 0 for _, cleared in by_distance.values())
    assert max(by_distance, key=lambda distance: by_distance[distance][0]) == 126
    print("規則檢查通過：「剩不到 12 幀就跳」20 關都過關、每關 1658 分；"
          "固定距離最好的是 126 像素，平均 330.15 分，沒有一關過關。")


def check_browser_game():
    cases = [(level, policy, value, rules.MAX_SPEED) for policy, value in POLICIES for level in LEVELS]
    # 實驗「沒看過的速度」會讓遊戲最快只加到 12，這個模式也要兩邊相同
    cases += [(level, policy, value, 12) for policy, value in (("frames", 12), ("random", 16)) for level in LEVELS]
    script = """
        import { RULES, CACTI, createGame, step } from './notes/19_stanford/game.js';
        import { wantsJump as ruleWantsJump } from './notes/19_stanford/players.js';
        function wantsJump(game, policy, value, randomState) {
            if (policy === 'never') return false;
            if (policy === 'random') {
                randomState[0] = (randomState[0] * 16807) % 2147483647;
                return randomState[0] % value === 0;
            }
            return ruleWantsJump(game, policy, value);
        }
        const traces = JSON.parse(process.argv[1]).map(([level, policy, value, maxSpeed]) => {
            const game = createGame(level, maxSpeed);
            const randomState = [level + 1000];
            const trace = [];
            while (!game.over) {
                step(game, wantsJump(game, policy, value, randomState));
                trace.push([
                    game.frame, game.speed, game.distance, game.height, game.rise, game.inAir,
                    game.jumps, game.passed, game.untilNextCactus, game.over, game.cleared, game.randomState,
                    game.cacti.map((cactus) => [cactus.name, cactus.x, cactus.passed]),
                ]);
            }
            return trace;
        });
        console.log(JSON.stringify({ rules: RULES, cacti: CACTI, traces }));
    """
    output = json.loads(subprocess.check_output(
        ["node", "--input-type=module", "-e", script, json.dumps(cases)], cwd=Path(__file__).resolve().parents[2]
    ))

    # 兩邊的設定值要一樣，免得只改了其中一邊
    assert output["rules"] == {
        "worldWidth": rules.WORLD_WIDTH, "framesPerSecond": rules.FRAMES_PER_SECOND,
        "dinoX": rules.DINO_X, "dinoWidth": rules.DINO_WIDTH, "dinoHeight": rules.DINO_HEIGHT,
        "jumpSpeed": rules.JUMP_SPEED, "gravity": rules.GRAVITY,
        "startSpeed": rules.START_SPEED, "maxSpeed": rules.MAX_SPEED, "acceleration": rules.ACCELERATION,
        "clearFrames": rules.CLEAR_FRAMES, "spawnX": rules.SPAWN_X,
        "minGapFrames": rules.MIN_GAP_FRAMES, "maxGapFrames": rules.MAX_GAP_FRAMES,
        "pixelsPerPoint": rules.PIXELS_PER_POINT,
    }
    assert [(cactus["name"], cactus["width"], cactus["height"]) for cactus in output["cacti"]] == list(rules.CACTI)

    # 逐幀比對：不只比最後的分數，否則兩邊中間走的不一樣也可能剛好同分
    frames = 0
    for case, browser_trace in zip(cases, output["traces"], strict=True):
        python_trace = []
        play(*case, trace=python_trace)
        assert len(python_trace) == len(browser_trace), case
        for python_frame, browser_frame in zip(python_trace, browser_trace):
            assert python_frame == browser_frame, (case, python_frame, browser_frame)
        frames += len(python_trace)
    print(f"Python 和 JS 在 {len(cases)} 局共 {frames} 幀，每一幀的狀態都相同。")


def check_baseline():
    """核對基準實驗：投影片讀的 rules.json 是不是最新的，還有投影片和筆記引用的數字"""
    result = json.loads(main.OUTPUT.read_text())
    # rules.json 要和現在的程式重跑一次的結果相同，免得改了規則卻忘了重跑 main.py
    assert result == json.loads(json.dumps(main.experiment())), "請重跑 main.py"

    # 挑門檻的關卡和算成績的關卡不能重疊，兩條規則試的門檻要一樣多
    assert not set(main.VALIDATION_LEVELS) & set(main.TEST_LEVELS)
    assert len(main.DISTANCE_CANDIDATES) == len(main.FRAMES_CANDIDATES) == 40

    players = {player["id"]: player for player in result["players"]}
    assert (players["distance"]["value"], players["frames"]["value"]) == (130, 15)
    # 看剩幾幀：12 到 19 幀在驗證關卡都 20 關全過，取中間的 15 幀
    assert [row["value"] for row in result["tuning"]["frames"] if row["cleared"] == 20] == list(range(12, 20))
    # 看距離：40 個門檻在驗證關卡沒有過任何一關
    assert all(row["cleared"] == 0 for row in result["tuning"]["distance"])
    tests = {name: player["test"] for name, player in players.items()}
    assert (tests["frames"]["average"], tests["frames"]["cleared"], tests["frames"]["deviation"]) == (1658, 20, 0)
    assert (tests["distance"]["average"], tests["distance"]["best"], tests["distance"]["cleared"]) == (284.75, 720, 0)
    assert tests["distance"]["deviation"] == 200.4 and set(tests["distance"]["hits"]) == {"巨大的"}
    assert (tests["stanford"]["average"], tests["stanford"]["cleared"]) == (14.7, 0)
    assert (tests["always"]["average"], tests["always"]["cleared"]) == (14, 0)
    assert result["clear_score"] == 1658

    # 重播頁是用 JS 即時照規則玩的，確認它玩出來的每一關和 rules.json 記的相同
    cases = [(level, player["policy"], player["value"]) for player in result["players"] for level in result["test_levels"]]
    script = """
        import { createGame, step, score, nearestCactus } from './notes/19_stanford/game.js';
        import { wantsJump } from './notes/19_stanford/players.js';
        console.log(JSON.stringify(JSON.parse(process.argv[1]).map(([level, policy, value]) => {
            const game = createGame(level);
            while (!game.over) step(game, wantsJump(game, policy, value));
            return [score(game), game.frame, game.cleared ? null : nearestCactus(game).name];
        })));
    """
    output = json.loads(subprocess.check_output(
        ["node", "--input-type=module", "-e", script, json.dumps(cases)], cwd=Path(__file__).resolve().parents[2]
    ))
    expected = [[test["scores"][index], test["end_frames"][index], test["hits"][index]]
                for test in (player["test"] for player in result["players"]) for index in range(len(result["test_levels"]))]
    assert output == expected
    print(f"基準實驗檢查通過：rules.json 是最新的，重播頁的 JS 在 {len(cases)} 局玩出來的分數、結束的幀數和撞到的仙人掌都相同。")


def check_network(retrain: bool):
    """核對神經網路的實驗結果（network.json）。retrain 為 True 時整個重新訓練一次再比對，大約要四分鐘"""
    result = json.loads(NETWORK_OUTPUT.read_text())
    runs = result["runs"]
    schedules, groups, seeds = ("slow", "fast", "none"), tuple(network.GROUPS), tuple(range(1, 21))
    assert [(run["schedule"], run["group"], run["seed"]) for run in runs] == [
        (schedule, group, seed) for schedule in schedules for group in groups for seed in seeds]
    assert result["schedules"] == {"slow": 150000, "fast": 50000, "none": 0}
    assert result["validation_levels"] == list(main.VALIDATION_LEVELS) and result["test_levels"] == list(main.TEST_LEVELS)
    assert (result["total_frames"], result["check_every"], result["goal"]) == (400000, 10000, 18)

    for run in runs:
        with_frames = network.GROUPS[run["group"]]
        curve = run["curve"]
        assert [point["frames"] for point in curve] == list(range(10000, 400001, 10000))
        # 「學會」是學習曲線上第一次過 18 關的那一幀。120 次訓練都有學會
        assert run["reached"] == next(point["frames"] for point in curve if point["cleared"] >= result["goal"])
        # 留下來的那一版網路是驗證成績最好的一版，並列時取最早的
        top = max(curve, key=lambda point: (point["cleared"], point["average"]))
        assert run["best"] == next(point for point in curve if (point["cleared"], point["average"]) == (top["cleared"], top["average"]))
        # 只有「慢慢降」的種子 1 到 5 存了權重。用權重重玩驗證關卡和測試關卡，成績要和檔案裡記的相同
        assert (run["layers"] is not None) == (run["schedule"] == "slow" and run["seed"] <= 5)
        if run["layers"] is not None:
            again = network.summary(run["layers"], main.VALIDATION_LEVELS, with_frames)
            assert (again["cleared"], again["average"]) == (run["best"]["cleared"], run["best"]["average"])
            assert network.summary(run["layers"], main.TEST_LEVELS, with_frames) == run["test"]

    # 甲的第 5 格永遠是 0，乙的第 5 格是剩幾幀
    game = create_game(101)
    for _ in range(60): step(game, False)
    assert network.observe(game, False)[4] == 0 and network.observe(game, True)[4] > 0

    # 回報給使用者和寫進投影片的數字：(甲平均幾幀學會, 乙平均幾幀學會, 20 個種子裡乙比較早的次數)
    def reached(schedule, group):
        return [run["reached"] for run in runs if (run["schedule"], run["group"]) == (schedule, group)]
    headline = {}
    for schedule in schedules:
        plain, frames = reached(schedule, "plain"), reached(schedule, "frames")
        headline[schedule] = (statistics.mean(plain), statistics.mean(frames), sum(a > b for a, b in zip(plain, frames)))
    assert headline == {"slow": (183500, 104000, 20), "fast": (161500, 80500, 20), "none": (149500, 79500, 19)}
    # 第一次只跑種子 1 到 5 時回報的數字，現在是「慢慢降」的前 5 個
    assert reached("slow", "plain")[:5] == [150000, 160000, 150000, 250000, 150000]
    assert reached("slow", "frames")[:5] == [80000, 90000, 130000, 190000, 100000]

    # 學會以後穩不穩：之後每一次考試，有幾成還維持在 18 關以上
    def steady(schedule, group):
        later = [point["cleared"] >= result["goal"] for run in runs if (run["schedule"], run["group"]) == (schedule, group)
                 for point in run["curve"] if point["frames"] > run["reached"]]
        return round(100 * sum(later) / len(later))
    assert {schedule: (steady(schedule, "plain"), steady(schedule, "frames")) for schedule in schedules} == {
        "slow": (53, 69), "fast": (61, 74), "none": (51, 71)}
    # 留下來的那一版在測試關卡：120 次裡有 117 次是 20 關全過
    assert sum(run["test"]["cleared"] == 20 for run in runs) == 117
    print("神經網路檢查通過：120 次訓練的學習曲線和成績前後一致，存下來的 10 組權重重玩的成績和 network.json 相同。"
          "三種降法下，乙都比甲早學會（20、20、19 個種子）。")

    if retrain:
        import train   # 這裡才需要 PyTorch
        from concurrent.futures import ProcessPoolExecutor
        with ProcessPoolExecutor(max_workers=16) as pool:
            fresh = list(pool.map(train.run, train.jobs()))
        assert json.loads(json.dumps(fresh)) == runs, "重新訓練的結果和 network.json 不同"
        print("重新訓練 120 次，學習曲線、權重和成績都和 network.json 完全相同。")


def check_more_experiments():
    """核對另外兩個實驗（存的經驗數量、沒看過的速度）寫進投影片的數字"""
    notes = NETWORK_OUTPUT.parent
    goal = 18

    def of(runs, group):
        return [run for run in runs if run["group"] == group]

    def learning(runs):
        """(甲平均幾幀學會, 乙平均幾幀學會, 乙比較早的次數, 甲學會後還穩的百分比, 乙學會後還穩的百分比)"""
        for run in runs:
            assert run["reached"] == next(point["frames"] for point in run["curve"] if point["cleared"] >= goal)
        plain, frames = of(runs, "plain"), of(runs, "frames")
        def steady(group):
            later = [point["cleared"] >= goal for run in group for point in run["curve"] if point["frames"] > run["reached"]]
            return round(100 * sum(later) / len(later))
        return (statistics.mean(run["reached"] for run in plain), statistics.mean(run["reached"] for run in frames),
                sum(a["reached"] > b["reached"] for a, b in zip(plain, frames)), steady(plain), steady(frames))

    # 存的經驗數量：1,000 筆和 5,000 筆各訓練 20 次。50,000 筆是主實驗的「慢慢降」
    memory = json.loads((notes / "network_memory.json").read_text())
    assert memory["memory_sizes"] == [1000, 5000] and memory["default_memory"] == 50000
    assert [(run["memory"], run["group"], run["seed"]) for run in memory["runs"]] == [
        (size, group, seed) for size in (1000, 5000) for group in network.GROUPS for seed in range(1, 21)]
    assert learning([run for run in memory["runs"] if run["memory"] == 1000]) == (130000, 88500, 19, 43, 52)
    assert learning([run for run in memory["runs"] if run["memory"] == 5000]) == (132500, 99500, 17, 55, 68)

    def unseen(runs):
        """沒看過的速度：(練習過的速度平均過幾關, 沒看過的速度平均過幾關, 幾次 20 關全過, 幾次一關都沒過)，甲乙各一組"""
        result = []
        for group in network.GROUPS:
            full = [run["test_full"]["cleared"] for run in of(runs, group)]
            result.append((statistics.mean(run["test"]["cleared"] for run in of(runs, group)), statistics.mean(full),
                           sum(cleared == 20 for cleared in full), sum(cleared == 0 for cleared in full)))
        return result

    # 沒看過的速度：先用種子 1 到 20 試跑，再用種子 21 到 120 確認。投影片畫的是後面這 100 次
    pilot = json.loads((notes / "network_speed.json").read_text())
    confirm = json.loads((notes / "network_speed_more.json").read_text())
    assert pilot["slow_cap"] == confirm["slow_cap"] == 12
    assert pilot["seeds"] == list(range(1, 21)) and confirm["seeds"] == list(range(21, 121))
    assert not set(pilot["seeds"]) & set(confirm["seeds"])
    assert unseen(pilot["runs"]) == [(20, 6, 6, 14), (19.9, 12.45, 11, 6)]
    assert unseen(confirm["runs"]) == [(20, 6.37, 28, 62), (19.99, 14.67, 71, 24)]
    print("另外兩個實驗檢查通過：只記 1,000 或 5,000 筆經驗時乙仍比較早學會（19、17 個種子）；"
          "沒看過的速度下，100 次訓練裡乙有 71 次 20 關全過，甲有 28 次。")


if __name__ == "__main__":
    check_rules()
    check_browser_game()
    check_baseline()
    check_network(retrain="--retrain" in sys.argv)
    check_more_experiments()
