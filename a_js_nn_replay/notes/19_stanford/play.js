// 這裡負責畫面和按鍵。遊戲規則全部在 game.js，這裡不改任何規則。
import { RULES, createGame, step, score, nearestCactus } from "./game.js";
import { PDF_SCALE, VIEW_HEIGHT, drawScene, freeze } from "./draw.js";
import { wantsJump } from "./players.js";

const STEP_MS = 1000 / RULES.framesPerSecond;
const CLEAR_SECONDS = RULES.clearFrames / RULES.framesPerSecond;
const RESTART_WAIT_MS = 500;    // 撞上後等半秒才能重開，避免連按時直接跳過結果

const slide = document.getElementById("play");
const stage = slide.querySelector(".stage");
const canvas = document.getElementById("game");
const context = canvas.getContext("2d");
const message = document.getElementById("game-message");
const readout = {
    level: document.getElementById("game-level"),
    score: document.getElementById("game-score"),
    best: document.getElementById("game-best"),
    speed: document.getElementById("game-speed"),
    distance: document.getElementById("game-distance"),
    left: document.getElementById("game-left"),
};

// 網址加上 ?pdf 是要輸出成 PDF：畫面停在恐龍正跳過仙人掌的那一幀，畫布也畫得比較細
const forPdf = new URLSearchParams(location.search).has("pdf");
let game = createGame(1);
let phase = "ready";        // ready 等開始、running 進行中、paused 暫停、over 撞上了、still 輸出 PDF 用的靜止畫面
if (forPdf) {
    phase = "still";
    // 先照「剩不到 15 幀就跳」玩 10 秒，再往下找恐龍跳到半空中的那一幀
    while (game.frame < 600 || game.height < 80) step(game, wantsJump(game, "frames", 15));
}
let wantJump = false;       // 玩家按了跳，下一幀交給規則處理
let best = 0;
let slideVisible = false;
let lastTime = 0;
let unspentTime = 0;
let overAt = 0;
let scale = 1;

// ---------- 按鍵與點擊 ----------

/** 玩家按一下：依目前狀態決定是開始、繼續、跳，還是重開一局 */
function press() {
    if (phase === "ready" || phase === "paused") {
        phase = "running";
        lastTime = 0;
    } else if (phase === "running") {
        wantJump = true;
    } else if (performance.now() - overAt >= RESTART_WAIT_MS) {
        game = createGame(game.level + 1);
        phase = "running";
        lastTime = 0;
    }
    showMessage();
}

function pause() {
    if (phase !== "running") return;
    phase = "paused";
    wantJump = false;
    showMessage();
}

window.addEventListener("keydown", (event) => {
    if (event.code !== "Space" && event.code !== "ArrowUp") return;
    // 這張投影片在畫面上才接手按鍵，其他投影片照常用空白鍵捲動
    const onControl = event.target instanceof Element && event.target.closest("a, button, input");
    if (!slideVisible || onControl) return;
    event.preventDefault();
    if (!event.repeat) press();
});
stage.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    press();
});
new IntersectionObserver(([entry]) => {
    slideVisible = entry.intersectionRatio >= 0.5;
    if (!slideVisible) pause();
}, { threshold: [0, 0.5, 1] }).observe(slide);
document.addEventListener("visibilitychange", () => {
    if (document.hidden) pause();
});

// ---------- 文字 ----------

function showMessage() {
    let text = "";
    if (phase === "ready") text = "按空白鍵或點一下畫面，開始第 " + game.level + " 局";
    if (phase === "paused") text = "暫停中，按空白鍵繼續";
    if (phase === "over" && game.cleared) {
        text = "過關：持續 " + CLEAR_SECONDS + " 秒沒有撞上仙人掌，得 " + score(game) + " 分。按空白鍵再玩一局";
    } else if (phase === "over") {
        const hit = nearestCactus(game);
        text = "撞上" + hit.name + "仙人掌，本局得 " + score(game) + " 分。按空白鍵再玩一局";
    }
    message.replaceChildren();
    if (text !== "") {
        const bubble = document.createElement("span");
        bubble.textContent = text;
        message.append(bubble);
    }
}

function showReadout() {
    const cactus = nearestCactus(game);
    readout.level.textContent = game.level;
    readout.score.textContent = score(game);
    readout.best.textContent = best;
    readout.speed.textContent = game.speed.toFixed(1);
    readout.distance.textContent = cactus === null ? "—" : Math.max(0, Math.round(cactus.distance));
    readout.left.textContent = Math.ceil((RULES.clearFrames - game.frame) / RULES.framesPerSecond);
}

// ---------- 畫圖 ----------

function draw() {
    context.setTransform(scale, 0, 0, scale, 0, 0);
    drawScene(context, game, phase === "running");
}

/** 畫布的實際像素跟著螢幕解析度和版面寬度調整，線條才不會糊 */
function resize() {
    const width = canvas.clientWidth * devicePixelRatio;
    scale = width / RULES.worldWidth;
    canvas.width = Math.round(width);
    canvas.height = Math.round(VIEW_HEIGHT * scale);
    draw();
}

// ---------- 主迴圈 ----------

function tick(time) {
    if (phase === "running") {
        if (lastTime === 0) lastTime = time;
        // 螢幕更新頻率不一定是每秒 60 次，所以累積時間，湊滿一幀才推進規則
        unspentTime = Math.min(unspentTime + time - lastTime, STEP_MS * 5);
        lastTime = time;
        while (unspentTime >= STEP_MS && !game.over) {
            step(game, wantJump);
            wantJump = false;
            unspentTime -= STEP_MS;
        }
        if (game.over) {
            phase = "over";
            overAt = performance.now();
            unspentTime = 0;
            best = Math.max(best, score(game));
            showMessage();
        }
    }
    showReadout();
    draw();
    requestAnimationFrame(tick);
}

showMessage();
if (forPdf) {
    // 輸出 PDF：用固定的大小畫一次，換成圖片，之後不再更新
    scale = PDF_SCALE;
    canvas.width = RULES.worldWidth * scale;
    canvas.height = VIEW_HEIGHT * scale;
    showReadout();
    draw();
    freeze(canvas);
} else {
    new ResizeObserver(resize).observe(canvas);
    resize();
    requestAnimationFrame(tick);
}
