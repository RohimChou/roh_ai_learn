"""不用訓練的規則先玩一輪，當成之後神經網路要比的基準（baseline）。

四條規則都只做一件事：每一幀決定「跳」或「繼續跑」。
其中兩條的門檻是在驗證關卡挑的，成績一律用另外 20 關測試關卡算，挑門檻時不看測試關卡。
"""
import json
import statistics
from pathlib import Path

from game import CLEAR_FRAMES, Game, create_game, nearest_cactus, score, step

VALIDATION_LEVELS = range(1, 21)     # 挑門檻用。設計遊戲規則時也看過這 20 關
TEST_LEVELS = range(101, 121)        # 算成績用。挑門檻和設計規則時都沒看過
# 兩條規則各試 40 個門檻，調整的機會一樣多
DISTANCE_CANDIDATES = range(10, 401, 10)   # 10、20、…、400 像素
FRAMES_CANDIDATES = range(1, 41)           # 1、2、…、40 幀
STANFORD_DISTANCE = 200                    # Stanford 報告第 5.2 節用的 200 像素
# 投影片的伺服器只看得到 notes/19_stanford 這個資料夾，所以結果直接寫到那裡
OUTPUT = Path(__file__).resolve().parents[2] / "notes" / "19_stanford" / "rules.json"


def wants_jump(game: Game, policy: str, value: int) -> bool:
    """依規則決定這一幀要不要跳。JS 版在 notes/19_stanford/players.js，兩邊寫法要一樣"""
    if policy == "always": return True      # 一落地就跳（在空中選跳沒有作用）
    nearest = nearest_cactus(game)
    if nearest is None: return False        # 前面沒有仙人掌，繼續跑
    # 看距離：離仙人掌不到 value 像素就跳
    if policy == "distance": return nearest.distance < value
    # 看剩幾幀：照現在的速度，估計不到 value 幀就會碰到仙人掌，就跳。例：120 像素 ÷ 每幀 6 像素 = 20 幀
    return nearest.distance / game.speed < value


def play(level: int, policy: str, value: int) -> Game:
    """用指定的規則玩完一關"""
    game = create_game(level)
    while not game.over:
        step(game, wants_jump(game, policy, value))
    return game


def summary(levels: range, policy: str, value: int) -> dict:
    """同一條規則玩完每一關，回傳每關的結果和整體成績"""
    games = [play(level, policy, value) for level in levels]
    scores = [score(game) for game in games]
    return {
        "scores": scores,
        "end_frames": [game.frame for game in games],
        # 撞到哪一種仙人掌。過關的那一關記成 None
        "hits": [None if game.cleared else nearest_cactus(game).cactus.name for game in games],
        "cleared": sum(game.cleared for game in games),
        "average": statistics.mean(scores),
        "best": max(scores),
        "deviation": round(statistics.stdev(scores), 1),   # 樣本標準差，除以 n − 1
    }


def tune(policy: str, candidates: range) -> tuple[int, list[dict]]:
    """在驗證關卡把每個門檻都試一次，回傳 (平均分最高的門檻, 每個門檻的成績)"""
    curve = []
    for value in candidates:
        result = summary(VALIDATION_LEVELS, policy, value)
        curve.append({"value": value, "average": result["average"], "cleared": result["cleared"]})
    top = max(row["average"] for row in curve)
    tied = [row["value"] for row in curve if row["average"] == top]
    # 好幾個門檻並列最高時取中間那個，離兩邊會出錯的門檻都遠一點。例：12 到 18 幀並列就取 15 幀
    return tied[(len(tied) - 1) // 2], curve


def experiment() -> dict:
    distance, distance_curve = tune("distance", DISTANCE_CANDIDATES)
    frames, frames_curve = tune("frames", FRAMES_CANDIDATES)
    players = [
        {"id": "always", "policy": "always", "value": 0, "tuned": False},
        {"id": "stanford", "policy": "distance", "value": STANFORD_DISTANCE, "tuned": False},
        {"id": "distance", "policy": "distance", "value": distance, "tuned": True},
        {"id": "frames", "policy": "frames", "value": frames, "tuned": True},
    ]
    for player in players:
        player["test"] = summary(TEST_LEVELS, player["policy"], player["value"])
    return {
        "validation_levels": list(VALIDATION_LEVELS),
        "test_levels": list(TEST_LEVELS),
        "clear_frames": CLEAR_FRAMES,
        "clear_score": score(play(TEST_LEVELS[0], "frames", frames)) if players[3]["test"]["cleared"] else None,
        "tuning": {"distance": distance_curve, "frames": frames_curve},
        "players": players,
    }


if __name__ == "__main__":
    result = experiment()
    OUTPUT.write_text(json.dumps(result, ensure_ascii=False, separators=(",", ":")) + "\n")
    for player in result["players"]:
        test = player["test"]
        print(f"{player['id']:9} 門檻 {player['value']:3}  平均 {test['average']:7.2f}  最高 {test['best']:4}  "
              f"標準差 {test['deviation']:6}  過關 {test['cleared']:2} / {len(result['test_levels'])}")
    print(f"結果已寫到 {OUTPUT}")
