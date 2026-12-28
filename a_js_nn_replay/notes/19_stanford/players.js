// 不用訓練的規則：每一幀看遊戲狀態，決定「跳」或「繼續跑」。這裡不碰畫面。
// Python 版在 training/26_19_dino/main.py 的 wants_jump，兩邊寫法要一樣。
import { nearestCactus, score } from "./game.js";

/** 依規則決定這一幀要不要跳 */
export function wantsJump(game, policy, value) {
    if (policy === "always") return true;       // 一落地就跳（在空中選跳沒有作用）
    const nearest = nearestCactus(game);
    if (nearest === null) return false;         // 前面沒有仙人掌，繼續跑
    // 看距離：離仙人掌不到 value 像素就跳
    if (policy === "distance") return nearest.distance < value;
    // 看剩幾幀：照現在的速度，估計不到 value 幀就會碰到仙人掌，就跳。例：120 像素 ÷ 每幀 6 像素 = 20 幀
    return nearest.distance / game.speed < value;
}

/** 規則的名字。例：「不到 130 像素就跳」 */
export function ruleName(policy, value) {
    if (policy === "always") return "一落地就跳";
    if (policy === "distance") return "不到 " + value + " 像素就跳";
    return "剩不到 " + value + " 幀就跳";
}

/** 用一句話說明這條規則在目前這一幀看到什麼、決定做什麼 */
export function explain(game, policy, value) {
    if (game.cleared) return "過關，拿到 " + score(game) + " 分";
    if (game.over) {
        return "第 " + game.frame + " 幀撞到" + nearestCactus(game).name + "仙人掌，拿到 " + score(game) + " 分";
    }
    if (game.inAir) return "恐龍在空中，要等落地才能再跳";
    if (policy === "always") return "恐龍在地面上 → 跳";
    const nearest = nearestCactus(game);
    if (nearest === null) return "前面沒有仙人掌 → 繼續跑";
    const jump = wantsJump(game, policy, value);
    const action = jump ? " → 跳" : " → 繼續跑";
    if (policy === "distance") {
        return "離仙人掌 " + nearest.distance.toFixed(1) + " 像素，"
            + (jump ? "小於" : "還沒小於") + " " + value + " 像素" + action;
    }
    return nearest.distance.toFixed(1) + " 像素 ÷ 每幀 " + game.speed.toFixed(2) + " 像素 = "
        + (nearest.distance / game.speed).toFixed(1) + " 幀，"
        + (jump ? "小於" : "還沒小於") + " " + value + " 幀" + action;
}
