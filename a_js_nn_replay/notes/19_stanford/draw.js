// 把一局遊戲目前的狀態畫到畫布上。試玩（play.js）和重播（rules.js）共用這一份。
import { RULES } from "./game.js";

export const VIEW_HEIGHT = 220;    // 畫面高 220 像素
export const PDF_SCALE = 3;        // 輸出 PDF 時，畫布每一像素畫成 3 × 3 像素，印出來才不會糊
const GROUND_Y = 190;              // 地面在畫面第 190 像素的高度

// 下面的畫圖函式都畫在這三個變數指到的畫布和遊戲上，由 drawScene 設定
let context = null;
let game = null;
let running = false;

/** 先替每個形狀描深色粗邊，再全部填色，重疊處的邊線會被蓋掉，只留外框 */
function outlined(shapes, fill) {
    context.lineJoin = "round";
    context.lineWidth = 4;
    context.strokeStyle = "#143f36";
    for (const shape of shapes) context.stroke(shape);
    context.fillStyle = fill;
    for (const shape of shapes) context.fill(shape);
}

function roundedBox(x, y, width, height, radius) {
    const shape = new Path2D();
    shape.roundRect(x, y, width, height, radius);
    return shape;
}

function drawHills(offset, baseY, bump, period, color) {
    context.beginPath();
    let x = -(offset % period) - period;
    context.moveTo(x, GROUND_Y);
    context.lineTo(x, baseY);
    while (x < RULES.worldWidth + period) {
        context.quadraticCurveTo(x + period * 0.25, baseY - bump, x + period * 0.5, baseY);
        context.quadraticCurveTo(x + period * 0.75, baseY + bump * 0.5, x + period, baseY);
        x += period;
    }
    context.lineTo(x, GROUND_Y);
    context.fillStyle = color;
    context.fill();
}

function drawBackground() {
    const sky = context.createLinearGradient(0, 0, 0, GROUND_Y);
    sky.addColorStop(0, "#fdf1cf");
    sky.addColorStop(1, "#fffaf0");
    context.fillStyle = sky;
    context.fillRect(0, 0, RULES.worldWidth, VIEW_HEIGHT);

    context.fillStyle = "#fbe3ac";
    context.beginPath();
    context.arc(650, 62, 46, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = "#f7ad4b";
    context.beginPath();
    context.arc(650, 62, 27, 0, Math.PI * 2);
    context.fill();

    // 遠的沙丘動得慢，近的動得快，看起來才有前後
    drawHills(game.distance * 0.08, 150, 26, 420, "#f6d79f");
    drawHills(game.distance * 0.25 + 130, 172, 16, 300, "#e5bb7d");

    context.fillStyle = "#efd5a3";
    context.fillRect(0, GROUND_Y, RULES.worldWidth, VIEW_HEIGHT - GROUND_Y);
    context.strokeStyle = "#dca964";
    context.lineWidth = 3;
    context.lineCap = "round";
    context.beginPath();
    for (const [start, depth, length] of [[40, 10, 34], [190, 20, 22], [330, 9, 46], [470, 21, 30], [600, 12, 18], [710, 19, 40]]) {
        const x = ((start - game.distance) % RULES.worldWidth + RULES.worldWidth) % RULES.worldWidth;
        context.moveTo(x, GROUND_Y + depth);
        context.lineTo(x + length, GROUND_Y + depth);
    }
    context.stroke();
    context.strokeStyle = "#25584a";
    context.lineWidth = 3;
    context.beginPath();
    context.moveTo(0, GROUND_Y);
    context.lineTo(RULES.worldWidth, GROUND_Y);
    context.stroke();
}

/** 一根仙人掌柱子，兩側各有一隻往上彎的手 */
function pillar(x, width, height, armSpan) {
    const shapes = [roundedBox(x, GROUND_Y - height, width, height + 2, width / 2)];
    if (armSpan > 0) {
        const low = GROUND_Y - height * 0.45;
        const high = GROUND_Y - height * 0.62;
        shapes.push(roundedBox(x - armSpan, low, armSpan + 2, 5, 2.5));
        shapes.push(roundedBox(x - armSpan, low - height * 0.22, 5, height * 0.22 + 5, 2.5));
        shapes.push(roundedBox(x + width - 2, high, armSpan + 2, 5, 2.5));
        shapes.push(roundedBox(x + width + armSpan - 5, high - height * 0.2, 5, height * 0.2 + 5, 2.5));
    }
    return shapes;
}

function drawCactus(cactus) {
    let shapes;
    if (cactus.name === "矮的") {
        shapes = pillar(cactus.x + 5, 8, 34, 5);
    } else if (cactus.name === "高的") {
        shapes = pillar(cactus.x + 8, 10, 52, 8);
    } else if (cactus.name === "巨大的") {
        shapes = pillar(cactus.x + 10, 16, 80, 10);
    } else {
        shapes = [
            ...pillar(cactus.x + 5, 9, 35, 5),
            ...pillar(cactus.x + 25, 10, 40, 6),
            ...pillar(cactus.x + 46, 9, 33, 5),
        ];
    }
    outlined(shapes, "#558f64");
}

function drawDino() {
    // 以恐龍左下角為原點，往上是負的。碰撞用的方框是寬 40、高 44，圖稍微畫大一點
    context.save();
    context.translate(RULES.dinoX, GROUND_Y - game.height);

    // 腿：跑步時每 6 幀換一次腳，在空中把腳縮起來
    const leftUp = game.inAir || (running && Math.floor(game.frame / 6) % 2 === 0);
    const rightUp = game.inAir || (running && !leftUp);
    const legs = [
        roundedBox(9, leftUp ? -13 : -10, 7, leftUp ? 8 : 10, 3),
        roundedBox(21, rightUp ? -13 : -10, 7, rightUp ? 8 : 10, 3),
    ];

    const spikes = new Path2D("M4 -30 L7 -39 L12 -33 L16 -42 L21 -35 L25 -43 L28 -34 Z");
    outlined([spikes], "#ff9856");

    const tail = new Path2D("M10 -28 Q-4 -27 -11 -36 Q-9 -14 12 -9 Z");
    const body = new Path2D();
    body.ellipse(18, -21, 14, 13, 0, 0, Math.PI * 2);
    const neck = roundedBox(21, -37, 12, 18, 5);
    const head = roundedBox(21, -49, 26, 18, 7);
    outlined([...legs, tail, body, neck, head], "#69ae81");

    // 肚子
    context.fillStyle = "#ffdf96";
    context.beginPath();
    context.ellipse(22, -17, 7, 8, 0, 0, Math.PI * 2);
    context.fill();

    // 手、嘴
    context.strokeStyle = "#143f36";
    context.lineWidth = 2;
    context.lineCap = "round";
    context.beginPath();
    context.moveTo(30, -24);
    context.lineTo(35, -21);
    context.moveTo(38, -36);
    context.lineTo(45, -36);
    context.stroke();

    // 眼睛：撞上時變成叉叉
    if (game.over && !game.cleared) {
        context.beginPath();
        context.moveTo(34, -45);
        context.lineTo(40, -39);
        context.moveTo(40, -45);
        context.lineTo(34, -39);
        context.stroke();
    } else {
        context.fillStyle = "#fffdf7";
        context.beginPath();
        context.arc(37, -42, 4, 0, Math.PI * 2);
        context.fill();
        context.fillStyle = "#143f36";
        context.beginPath();
        context.arc(38.5, -42, 2, 0, Math.PI * 2);
        context.fill();
    }
    context.restore();
}

/**
 * 畫出整個畫面。running 代表遊戲正在進行，恐龍的腳才會動。
 * skyCrop 把天空上緣切掉幾像素，重播時兩個畫面上下排，用它省一點高度。
 */
export function drawScene(targetContext, targetGame, isRunning, skyCrop = 0) {
    context = targetContext;
    game = targetGame;
    running = isRunning;
    context.save();
    context.translate(0, -skyCrop);
    drawBackground();
    for (const cactus of game.cacti) drawCactus(cactus);
    drawDino();
    context.restore();
}

/**
 * 輸出 PDF 用：把畫布上現在的畫面換成一張圖片。
 * Chrome 列印時不一定會把畫布縮放到版面上的大小，圖片才會照版面縮放。
 */
export function freeze(canvas) {
    const picture = new Image();
    picture.src = canvas.toDataURL("image/png");
    picture.alt = canvas.getAttribute("aria-label") ?? "";
    canvas.replaceWith(picture);
}
