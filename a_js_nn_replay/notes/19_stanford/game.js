// 這裡只放遊戲規則，不碰畫面和按鍵。Python 版在 training/26_19_dino/game.py，
// 兩邊逐段對應，改規則時要一起改，再跑同目錄的 check_results.py 逐幀比對。
// 數字都挑二進位能精確表示的值（0.5、1/256），兩邊算出來才會完全一樣。
export const RULES = {
    worldWidth: 800,        // 畫面寬 800 像素
    framesPerSecond: 60,    // 每秒更新 60 次，更新一次算一幀（frame）
    dinoX: 60,              // 恐龍左緣固定在第 60 像素，不會前後移動
    dinoWidth: 40,
    dinoHeight: 44,
    jumpSpeed: 10,          // 起跳那一幀往上 10 像素
    gravity: 0.5,           // 之後每一幀少升 0.5 像素。一次跳躍共 41 幀，最高離地 105 像素
    startSpeed: 6,          // 仙人掌一開始每幀靠近 6 像素
    maxSpeed: 20,           // 最快每幀靠近 20 像素
    acceleration: 1 / 256,  // 每幀加快 1/256 像素，大約 60 秒加到最快
    clearFrames: 5400,      // 撐滿 5400 幀（90 秒）沒撞上就算過關，這一局結束
    spawnX: 840,            // 仙人掌從畫面右邊外面出現
    minGapFrames: 55,       // 兩棵仙人掌至少隔 55 幀的路程
    maxGapFrames: 110,      // 最多隔 110 幀的路程
    pixelsPerPoint: 50,     // 每跑 50 像素得 1 分
};

// 四種仙人掌。例：「高的」寬 26、高 52 像素。
// 「巨大的」是為了讓起跳距離跟著速度變：每幀靠近 6 像素時要在離它 60～110 像素起跳，
// 每幀 20 像素時要在 200～544 像素起跳，兩段沒有重疊。少了它，只看距離、不看速度也跳得過。
export const CACTI = [
    { name: "矮的", width: 18, height: 34 },
    { name: "高的", width: 26, height: 52 },
    { name: "一叢", width: 60, height: 40 },
    { name: "巨大的", width: 36, height: 80 },
];

/** 產生亂數的方法和 js/bandit/model.js 相同，Python 也能算出同一串數字 */
function nextRandom(game) {
    game.randomState = (game.randomState * 16807) % 2147483647;
    return game.randomState;
}

/** 開一局新遊戲。同一個關卡編號每次都會出現同一批仙人掌。maxSpeed 是這一局最快加到多少 */
export function createGame(level, maxSpeed = RULES.maxSpeed) {
    const game = {
        level,
        randomState: level,
        frame: 0,                   // 這一局過了幾幀
        speed: RULES.startSpeed,    // 仙人掌目前每幀靠近幾像素
        distance: 0,                // 恐龍總共跑了幾像素
        height: 0,                  // 恐龍的腳離地幾像素
        rise: 0,                    // 恐龍下一幀要上升幾像素，負的代表下降
        inAir: false,
        jumps: 0,
        passed: 0,                  // 已經跳過幾棵仙人掌
        cacti: [],                  // 畫面上的仙人掌，由近到遠
        untilNextCactus: 0,         // 再跑幾像素會出現下一棵
        maxSpeed,
        over: false,                // 這一局結束了，可能是撞上，也可能是過關
        cleared: false,             // 撐滿時間過關
    };
    nextRandom(game);   // 相鄰關卡的第一個亂數太接近，從第二個開始用
    return game;
}

export function score(game) {
    return Math.floor(game.distance / RULES.pixelsPerPoint);
}

/** 最近一棵還沒跑過去的仙人掌。距離從恐龍前緣量到仙人掌前緣 */
export function nearestCactus(game) {
    const dinoFront = RULES.dinoX + RULES.dinoWidth;
    for (const cactus of game.cacti) {
        if (cactus.x + cactus.width > RULES.dinoX) {
            return { ...cactus, distance: cactus.x - dinoFront };
        }
    }
    return null;
}

/** 推進一幀。wantJump 代表這一幀玩家或模型選「跳」 */
export function step(game, wantJump) {
    if (game.over) return;

    // 1. 起跳：恐龍在地面上才能跳，在空中選跳沒有作用
    if (wantJump && !game.inAir) {
        game.inAir = true;
        game.rise = RULES.jumpSpeed;
        game.jumps += 1;
    }

    // 2. 恐龍上升或下降
    if (game.inAir) {
        game.height += game.rise;
        game.rise -= RULES.gravity;
        if (game.height <= 0) {
            game.height = 0;
            game.rise = 0;
            game.inAir = false;
        }
    }

    // 3. 仙人掌往左靠近，整棵離開恐龍身後就算跳過
    for (const cactus of game.cacti) {
        cactus.x -= game.speed;
        if (!cactus.passed && cactus.x + cactus.width <= RULES.dinoX) {
            cactus.passed = true;
            game.passed += 1;
        }
    }
    while (game.cacti.length > 0 && game.cacti[0].x + game.cacti[0].width < 0) {
        game.cacti.shift();
    }

    // 4. 補上下一棵仙人掌。間隔用「幾幀的路程」抽，速度愈快，隔得愈遠
    game.untilNextCactus -= game.speed;
    if (game.untilNextCactus <= 0) {
        const kind = CACTI[nextRandom(game) % CACTI.length];
        const gapFrames = RULES.minGapFrames
            + nextRandom(game) % (RULES.maxGapFrames - RULES.minGapFrames + 1);
        game.cacti.push({
            name: kind.name,
            width: kind.width,
            height: kind.height,
            x: RULES.spawnX + game.untilNextCactus,
            passed: false,
        });
        game.untilNextCactus += kind.width + gapFrames * game.speed;
    }

    // 5. 撞上：恐龍和仙人掌左右重疊，而且腳沒有高過仙人掌
    const dinoFront = RULES.dinoX + RULES.dinoWidth;
    for (const cactus of game.cacti) {
        const overlaps = cactus.x < dinoFront && cactus.x + cactus.width > RULES.dinoX;
        if (overlaps && game.height < cactus.height) {
            game.over = true;
        }
    }

    // 6. 計距離，下一幀再快一點
    game.frame += 1;
    game.distance += game.speed;
    game.speed = Math.min(game.maxSpeed, game.speed + RULES.acceleration);

    // 7. 過關：撐滿時間，而且最後一幀沒有撞上
    if (!game.over && game.frame >= RULES.clearFrames) {
        game.over = true;
        game.cleared = true;
    }
}
