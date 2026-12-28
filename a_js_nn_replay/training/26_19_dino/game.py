"""橫向跳躍遊戲的規則。這份和 notes/19_stanford/game.js 逐段對應，改規則時兩邊要一起改。

check_results.py 會讓 Python 和 JS 各玩同一批關卡，逐幀比對兩邊的狀態。
數字都挑二進位能精確表示的值（0.5、1/256），兩邊算出來才會完全一樣。
"""
from dataclasses import dataclass, field

WORLD_WIDTH = 800        # 畫面寬 800 像素
FRAMES_PER_SECOND = 60   # 每秒更新 60 次，更新一次算一幀（frame）
DINO_X = 60              # 恐龍左緣固定在第 60 像素，不會前後移動
DINO_WIDTH = 40
DINO_HEIGHT = 44
JUMP_SPEED = 10          # 起跳那一幀往上 10 像素
GRAVITY = 0.5            # 之後每一幀少升 0.5 像素。一次跳躍共 41 幀，最高離地 105 像素
START_SPEED = 6          # 仙人掌一開始每幀靠近 6 像素
MAX_SPEED = 20           # 最快每幀靠近 20 像素
ACCELERATION = 1 / 256   # 每幀加快 1/256 像素，大約 60 秒加到最快
CLEAR_FRAMES = 5400      # 撐滿 5400 幀（90 秒）沒撞上就算過關，這一局結束
SPAWN_X = 840            # 仙人掌從畫面右邊外面出現
MIN_GAP_FRAMES = 55      # 兩棵仙人掌至少隔 55 幀的路程
MAX_GAP_FRAMES = 110     # 最多隔 110 幀的路程
PIXELS_PER_POINT = 50    # 每跑 50 像素得 1 分

# 四種仙人掌：(名稱, 寬, 高)。例：「高的」寬 26、高 52 像素。
# 「巨大的」是為了讓起跳距離跟著速度變：每幀靠近 6 像素時要在離它 60～110 像素起跳，
# 每幀 20 像素時要在 200～544 像素起跳，兩段沒有重疊。少了它，只看距離、不看速度也跳得過。
CACTI = (
    ("矮的", 18, 34),
    ("高的", 26, 52),
    ("一叢", 60, 40),
    ("巨大的", 36, 80),
)


@dataclass
class Cactus:
    """畫面上的一棵仙人掌"""
    name: str
    width: int
    height: int
    x: float              # 仙人掌左緣在第幾像素
    passed: bool = False  # 整棵已經離開恐龍身後


@dataclass
class Game:
    """一局遊戲目前的狀態"""
    level: int
    random_state: int
    frame: int = 0                    # 這一局過了幾幀
    speed: float = START_SPEED        # 仙人掌目前每幀靠近幾像素
    distance: float = 0               # 恐龍總共跑了幾像素
    height: float = 0                 # 恐龍的腳離地幾像素
    rise: float = 0                   # 恐龍下一幀要上升幾像素，負的代表下降
    in_air: bool = False
    jumps: int = 0
    passed: int = 0                   # 已經跳過幾棵仙人掌
    cacti: list[Cactus] = field(default_factory=list)   # 畫面上的仙人掌，由近到遠
    until_next_cactus: float = 0      # 再跑幾像素會出現下一棵
    max_speed: float = MAX_SPEED      # 這一局最快加到多少。實驗「沒看過的速度」訓練時會調低
    over: bool = False                # 這一局結束了，可能是撞上，也可能是過關
    cleared: bool = False             # 撐滿時間過關


def next_random(game: Game) -> int:
    """產生亂數的方法和 js/bandit/model.js 相同，JS 也會算出同一串數字"""
    game.random_state = (game.random_state * 16807) % 2147483647
    return game.random_state


def create_game(level: int, max_speed: float = MAX_SPEED) -> Game:
    """開一局新遊戲。同一個關卡編號每次都會出現同一批仙人掌"""
    game = Game(level=level, random_state=level, max_speed=max_speed)
    next_random(game)   # 相鄰關卡的第一個亂數太接近，從第二個開始用
    return game


def score(game: Game) -> int:
    return int(game.distance // PIXELS_PER_POINT)


@dataclass
class Nearest:
    """最近一棵仙人掌，加上它離恐龍多遠"""
    cactus: Cactus
    distance: float   # 從恐龍前緣量到仙人掌前緣，單位是像素


def nearest_cactus(game: Game) -> Nearest | None:
    """最近一棵還沒跑過去的仙人掌。畫面上沒有仙人掌時回傳 None"""
    dino_front = DINO_X + DINO_WIDTH
    for cactus in game.cacti:
        if cactus.x + cactus.width > DINO_X:
            return Nearest(cactus, cactus.x - dino_front)
    return None


def step(game: Game, want_jump: bool) -> None:
    """推進一幀。want_jump 代表這一幀玩家或模型選「跳」"""
    if game.over: return

    # 1. 起跳：恐龍在地面上才能跳，在空中選跳沒有作用
    if want_jump and not game.in_air:
        game.in_air = True
        game.rise = JUMP_SPEED
        game.jumps += 1

    # 2. 恐龍上升或下降
    if game.in_air:
        game.height += game.rise
        game.rise -= GRAVITY
        if game.height <= 0:
            game.height = 0
            game.rise = 0
            game.in_air = False

    # 3. 仙人掌往左靠近，整棵離開恐龍身後就算跳過
    for cactus in game.cacti:
        cactus.x -= game.speed
        if not cactus.passed and cactus.x + cactus.width <= DINO_X:
            cactus.passed = True
            game.passed += 1
    while game.cacti and game.cacti[0].x + game.cacti[0].width < 0:
        game.cacti.pop(0)

    # 4. 補上下一棵仙人掌。間隔用「幾幀的路程」抽，速度愈快，隔得愈遠
    game.until_next_cactus -= game.speed
    if game.until_next_cactus <= 0:
        name, width, height = CACTI[next_random(game) % len(CACTI)]
        gap_frames = MIN_GAP_FRAMES + next_random(game) % (MAX_GAP_FRAMES - MIN_GAP_FRAMES + 1)
        game.cacti.append(Cactus(name, width, height, x=SPAWN_X + game.until_next_cactus))
        game.until_next_cactus += width + gap_frames * game.speed

    # 5. 撞上：恐龍和仙人掌左右重疊，而且腳沒有高過仙人掌
    dino_front = DINO_X + DINO_WIDTH
    for cactus in game.cacti:
        overlaps = cactus.x < dino_front and cactus.x + cactus.width > DINO_X
        if overlaps and game.height < cactus.height:
            game.over = True

    # 6. 計距離，下一幀再快一點
    game.frame += 1
    game.distance += game.speed
    game.speed = min(game.max_speed, game.speed + ACCELERATION)

    # 7. 過關：撐滿時間，而且最後一幀沒有撞上
    if not game.over and game.frame >= CLEAR_FRAMES:
        game.over = True
        game.cleared = True
