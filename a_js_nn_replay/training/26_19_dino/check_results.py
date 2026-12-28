"""核對遊戲規則，並用 Node.js 確認 Python 版（game.py）和 JS 版（notes/19_stanford/game.js）逐幀相同。"""
import json
import subprocess
from pathlib import Path

import game as rules
from game import Cactus, Game, create_game, nearest_cactus, score, step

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
    """依玩法決定這一幀要不要跳。JS 版在 check_browser_game 的 script 裡，兩邊寫法要一樣"""
    if policy == "never": return False
    if policy == "always": return True
    if policy == "random":
        random_state[0] = (random_state[0] * 16807) % 2147483647
        return random_state[0] % value == 0
    nearest = nearest_cactus(game)
    if nearest is None: return False
    if policy == "distance": return nearest.distance < value
    return nearest.distance / game.speed < value


def play(level: int, policy: str, value: int, trace: list | None = None) -> Game:
    """用指定的玩法玩完一關。有給 trace 就把每一幀的狀態記下來"""
    game = create_game(level)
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
    cases = [(level, policy, value) for policy, value in POLICIES for level in LEVELS]
    script = """
        import { RULES, CACTI, createGame, step, nearestCactus } from './notes/19_stanford/game.js';
        function wantsJump(game, policy, value, randomState) {
            if (policy === 'never') return false;
            if (policy === 'always') return true;
            if (policy === 'random') {
                randomState[0] = (randomState[0] * 16807) % 2147483647;
                return randomState[0] % value === 0;
            }
            const nearest = nearestCactus(game);
            if (nearest === null) return false;
            if (policy === 'distance') return nearest.distance < value;
            return nearest.distance / game.speed < value;
        }
        const traces = JSON.parse(process.argv[1]).map(([level, policy, value]) => {
            const game = createGame(level);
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
    print(f"Python 和 JS 在 {len(cases)} 局（{len(POLICIES)} 種玩法各 {len(LEVELS)} 關）共 {frames} 幀，每一幀的狀態都相同。")


if __name__ == "__main__":
    check_rules()
    check_browser_game()
