"""訓練好的神經網路怎麼玩遊戲：讀哪 5 個數字、怎麼算出兩個動作各值幾分、怎麼玩完一關。

這裡不需要 PyTorch。訓練在 train.py，訓練完的權重存在 notes/19_stanford/network.json。
"""
from game import MAX_SPEED, Game, create_game, nearest_cactus, score, step

GROUPS = {"plain": False, "frames": True}   # 甲 plain 第 5 格填 0，乙 frames 第 5 格填剩幾幀
# 網路讀的數字都先除以一個固定的值，縮到 0 到 1 左右，網路比較好學
FAR = 800            # 距離最多算到 800 像素，也是除數。前面沒有仙人掌時當成 800
TALLEST = 80         # 最高的仙人掌 80 像素
WIDEST = 60          # 最寬的仙人掌 60 像素
FAR_FRAMES = 60      # 剩幾幀最多算到 60 幀，也是除數
HIT_REWARD = -1      # 撞上扣 1 分，其他時候都是 0 分


def observe(game: Game, with_frames: bool) -> list[float]:
    """把遊戲狀態換成網路讀的 5 個數字。第 5 格只有乙那一組會填"""
    nearest = nearest_cactus(game)
    if nearest is None:
        distance, height, width = FAR, 0, 0
    else:
        distance, height, width = min(nearest.distance, FAR), nearest.cactus.height, nearest.cactus.width
    # 還剩幾幀會撞到 = 距離 ÷ 速度。例：120 像素 ÷ 每幀 6 像素 = 20 幀
    frames_left = min(distance / game.speed, FAR_FRAMES)
    return [distance / FAR, height / TALLEST, width / WIDEST, game.speed / MAX_SPEED,
            frames_left / FAR_FRAMES if with_frames else 0]


def forward(layers: list[dict], inputs: list[float]) -> list[float]:
    """不靠 PyTorch，照順序一顆一顆算出網路的輸出。之後重播頁的 JS 版要照同樣的順序算，兩邊的結果才會完全相同"""
    values = inputs
    for index, layer in enumerate(layers):
        outputs = []
        for weights, bias in zip(layer["weights"], layer["biases"]):
            total = bias
            for weight, value in zip(weights, values):
                total += weight * value
            # 最後一層以外都接 ReLU：小於 0 的改成 0
            outputs.append(total if index == len(layers) - 1 or total > 0 else 0)
        values = outputs
    return values


def act(game: Game, action: int) -> tuple[float, int, bool]:
    """做一次決定：0 是繼續跑一幀，1 是跳（一路算到落地）。回傳 (得失分, 過了幾幀, 這一局是否撞上)"""
    before = game.frame
    step(game, action == 1)
    while game.in_air and not game.over:
        step(game, False)
    crashed = game.over and not game.cleared
    return (HIT_REWARD if crashed else 0), game.frame - before, crashed


def play(layers: list[dict], level: int, with_frames: bool, max_speed: float = MAX_SPEED) -> Game:
    """用訓練好的網路玩完一關，不探索、不調整網路"""
    game = create_game(level, max_speed)
    while not game.over:
        run, jump = forward(layers, observe(game, with_frames))
        act(game, 1 if jump > run else 0)
    return game


def summary(layers: list[dict], levels: range, with_frames: bool, max_speed: float = MAX_SPEED) -> dict:
    games = [play(layers, level, with_frames, max_speed) for level in levels]
    scores = [score(game) for game in games]
    return {
        "scores": scores,
        "end_frames": [game.frame for game in games],
        "hits": [None if game.cleared else nearest_cactus(game).cactus.name for game in games],
        "cleared": sum(game.cleared for game in games),
        "average": sum(scores) / len(scores),
    }
