// 第二章的畫面：重播兩條規則、列出成績、畫出門檻怎麼挑。
// 成績和門檻都來自 rules.json（training/26_19_dino/main.py 算的），這裡不重算，只有重播是即時照規則玩。
import { RULES, createGame, step } from "./game.js";
import { PDF_SCALE, VIEW_HEIGHT, drawScene, freeze } from "./draw.js";
import { wantsJump, ruleName, explain } from "./players.js";

const SKY_CROP = 35;                            // 兩個畫面上下排，各切掉上緣 35 像素的天空
// 網址加上 ?pdf 是要輸出成 PDF：重播停在上面那條規則撞上的那一幀，畫布也畫得比較細
const forPdf = new URLSearchParams(location.search).has("pdf");
const LANE_HEIGHT = VIEW_HEIGHT - SKY_CROP;
const data = await (await fetch("rules.json")).json();
const players = Object.fromEntries(data.players.map((player) => [player.id, player]));
const levelCount = data.test_levels.length;
const number = (value) => value.toLocaleString("en-US", { maximumFractionDigits: 2 });
const nameOf = (player) => ruleName(player.policy, player.value);
const element = (id) => document.getElementById(id);

function make(tag, text, className) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (className) node.className = className;
    return node;
}

// ---------- 重播 ----------

const lanes = [
    { player: players.distance, canvas: element("upper-canvas"), status: element("upper-status") },
    { player: players.frames, canvas: element("lower-canvas"), status: element("lower-status") },
];
const controls = {
    level: element("level"), toggle: element("toggle"), back: element("back"), forward: element("forward"),
    rate: element("rate"), beforeCrash: element("before-crash"), seek: element("seek"), clock: element("clock"),
    upperRule: element("upper-rule"),
};
let levelIndex = 0;     // 目前看測試關卡裡的第幾關，從 0 算
let frame = 0;          // 目前重播到第幾幀
let lastFrame = 0;      // 兩個畫面都結束的那一幀，重播到這裡就停
let playing = false;
let lastTime = 0;
let unspentTime = 0;

for (const [index, level] of data.test_levels.entries()) {
    const option = make("option", "第 " + level + " 關");
    option.value = index;
    controls.level.append(option);
}
for (const id of ["distance", "stanford", "always"]) {
    const option = make("option", nameOf(players[id]));
    option.value = id;
    controls.upperRule.append(option);
}
element("lower-rule").textContent = nameOf(players.frames);

/** 換關卡或換規則後，兩個畫面都從第 0 幀重新開始 */
function restart() {
    for (const lane of lanes) lane.game = createGame(data.test_levels[levelIndex]);
    frame = 0;
    lastFrame = Math.max(...lanes.map((lane) => lane.player.test.end_frames[levelIndex]));
    controls.seek.max = lastFrame;
    controls.beforeCrash.disabled = lanes[0].player.test.hits[levelIndex] === null;
}

/** 重播到指定的那一幀。往回看時從頭重玩一次，因為規則是固定的，重玩的結果一定相同 */
function seekTo(target) {
    target = Math.max(0, Math.min(lastFrame, target));
    if (target < frame) restart();
    while (frame < target) {
        for (const lane of lanes) {
            if (!lane.game.over) step(lane.game, wantsJump(lane.game, lane.player.policy, lane.player.value));
        }
        frame += 1;
    }
    if (frame >= lastFrame) setPlaying(false);
    show();
}

function setPlaying(next) {
    playing = next;
    lastTime = 0;
    unspentTime = 0;
    controls.toggle.textContent = playing ? "⏸ 暫停" : "▶ 播放";
}

function show() {
    for (const lane of lanes) {
        const context = lane.canvas.getContext("2d");
        context.setTransform(lane.scale, 0, 0, lane.scale, 0, 0);
        drawScene(context, lane.game, playing && !lane.game.over, SKY_CROP);
        lane.status.textContent = explain(lane.game, lane.player.policy, lane.player.value);
    }
    // 兩個畫面的速度只跟過了幾幀有關，拿還沒結束的那個來顯示
    const alive = lanes.find((lane) => !lane.game.over) ?? lanes[1];
    controls.seek.value = frame;
    controls.clock.textContent = "第 " + frame + " 幀（" + (frame / RULES.framesPerSecond).toFixed(1)
        + " 秒），仙人掌每幀靠近 " + alive.game.speed.toFixed(2) + " 像素";
}

function tick(time) {
    if (playing) {
        if (lastTime === 0) lastTime = time;
        const stepMs = 1000 / Number(controls.rate.value);
        unspentTime = Math.min(unspentTime + time - lastTime, stepMs * 8);
        lastTime = time;
        const steps = Math.floor(unspentTime / stepMs);
        if (steps > 0) {
            unspentTime -= steps * stepMs;
            seekTo(frame + steps);
        }
    }
    requestAnimationFrame(tick);
}

controls.toggle.addEventListener("click", () => {
    if (!playing && frame >= lastFrame) seekTo(0);   // 已經播完，再按一次從頭播
    setPlaying(!playing);
    show();
});
controls.back.addEventListener("click", () => { setPlaying(false); seekTo(frame - 1); });
controls.forward.addEventListener("click", () => { setPlaying(false); seekTo(frame + 1); });
controls.seek.addEventListener("input", () => { setPlaying(false); seekTo(Number(controls.seek.value)); });
controls.beforeCrash.addEventListener("click", () => {
    setPlaying(false);
    seekTo(lanes[0].player.test.end_frames[levelIndex] - RULES.framesPerSecond);
});
controls.level.addEventListener("change", () => {
    levelIndex = Number(controls.level.value);
    setPlaying(false);
    restart();
    show();
});
controls.upperRule.addEventListener("change", () => {
    lanes[0].player = players[controls.upperRule.value];
    setPlaying(false);
    restart();
    show();
});
for (const lane of lanes) {
    lane.scale = 1;
    if (forPdf) continue;
    // 畫布的實際像素跟著螢幕解析度和版面寬度調整，線條才不會糊
    new ResizeObserver(() => {
        const width = lane.canvas.clientWidth * devicePixelRatio;
        lane.scale = width / RULES.worldWidth;
        lane.canvas.width = Math.round(width);
        lane.canvas.height = Math.round(LANE_HEIGHT * lane.scale);
        show();
    }).observe(lane.canvas);
}
restart();
if (forPdf) {
    // 輸出 PDF：停在上面那條規則撞上的那一幀，用固定的大小畫一次，換成圖片
    for (const lane of lanes) {
        lane.scale = PDF_SCALE;
        lane.canvas.width = RULES.worldWidth * PDF_SCALE;
        lane.canvas.height = LANE_HEIGHT * PDF_SCALE;
    }
    seekTo(lanes[0].player.test.end_frames[levelIndex]);
    for (const lane of lanes) freeze(lane.canvas);
    // 紙本選不了規則，下拉選單換成規則的名字
    controls.upperRule.replaceWith(make("b", nameOf(lanes[0].player)));
} else {
    show();
    requestAnimationFrame(tick);
}

// ---------- 成績 ----------

const sources = {
    always: "沒有門檻值",
    stanford: "沿用 Stanford 報告的 200 像素",
    distance: "在驗證關卡從 40 個候選值選出",
    frames: "在驗證關卡從 40 個候選值選出",
};
for (const player of data.players) {
    const row = make("tr");
    const name = make("th", nameOf(player));
    name.scope = "row";
    row.append(name, make("td", sources[player.id]), make("td", number(player.test.average) + " 分"),
        make("td", number(player.test.best) + " 分"), make("td", number(player.test.deviation)),
        make("td", player.test.cleared + " / " + levelCount));
    if (player.id === "frames") row.className = "winner";
    element("scores-body").append(row);
}

/** 這條規則最常撞上哪一種仙人掌。例：「20 關都撞上巨大的仙人掌」 */
function commonHit(player) {
    const counts = {};
    for (const hit of player.test.hits) {
        if (hit !== null) counts[hit] = (counts[hit] ?? 0) + 1;
    }
    const [name, count] = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
    return count === levelCount ? levelCount + " 關都撞上" + name + "仙人掌" : "最常撞上" + name + "仙人掌（" + count + " 關）";
}

const { distance, frames } = players;
element("scores-lead").textContent = "「" + nameOf(frames) + "」在 " + levelCount + " 關中過關 " + frames.test.cleared
    + " 關。「" + nameOf(distance) + "」是依距離判斷的規則中成績最好的，在 " + levelCount + " 關中過關 " + distance.test.cleared + " 關。";
// 這一張的重點是平均分數差多少，用紅字標出來
element("scores-takeaway").append("這兩種規則都只有一個門檻值，差別只在判斷依據是距離還是時間。",
    make("em", "平均分數由 " + number(distance.test.average) + " 分提高到 " + number(frames.test.average) + " 分。"),
    "依距離判斷的規則 " + commonHit(distance) + "。");

// ---------- 門檻 ----------

const SVG = "http://www.w3.org/2000/svg";
function svg(tag, attributes, text) {
    const node = document.createElementNS(SVG, tag);
    for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
    if (text !== undefined) node.textContent = text;
    return node;
}

/** 畫一張折線圖：橫軸是門檻，縱軸是驗證關卡的平均分 */
function drawChart(figure, rows, chosen, unit, tableBody) {
    const width = 480, height = 250, left = 46, right = 14, top = 20, bottom = 38;
    const plotWidth = width - left - right, plotHeight = height - top - bottom;
    const first = rows[0].value, last = rows.at(-1).value;
    const yMax = 1800;
    const x = (value) => left + (value - first) / (last - first) * plotWidth;
    const y = (value) => top + plotHeight - value / yMax * plotHeight;
    const chosenRow = rows.find((row) => row.value === chosen);

    const chart = svg("svg", { viewBox: "0 0 " + width + " " + height, tabindex: 0, role: "img" });
    chart.setAttribute("aria-label", "折線圖：" + rows.length + " 個候選值在驗證關卡的平均分數。平均分數最高的門檻值是 "
        + chosen + " " + unit + "，平均 " + number(chosenRow.average) + " 分。用左右方向鍵可以逐個候選值檢視。");

    // 格線和縱軸刻度
    for (const value of [0, 500, 1000, 1500]) {
        chart.append(svg("line", { x1: left, x2: width - right, y1: y(value), y2: y(value), class: "grid" }));
        chart.append(svg("text", { x: left - 8, y: y(value) + 4, "text-anchor": "end", class: "tick" }, number(value)));
    }
    chart.append(svg("text", { x: left - 8, y: top - 7, "text-anchor": "end", class: "tick" }, "平均分數"));
    // 橫軸刻度：每 10 個門檻標一個
    for (const row of rows.filter((_, index) => index % 10 === 9)) {
        chart.append(svg("text", { x: x(row.value), y: height - bottom + 18, "text-anchor": "middle", class: "tick" }, row.value));
    }
    chart.append(svg("text", { x: left + plotWidth / 2, y: height - 4, "text-anchor": "middle", class: "tick" }, "門檻值（" + unit + "）"));

    // 參考線：過關的分數
    chart.append(svg("line", { x1: left, x2: width - right, y1: y(data.clear_score), y2: y(data.clear_score), class: "reference" }));
    chart.append(svg("text", { x: width - right, y: y(data.clear_score) - 6, "text-anchor": "end", class: "tick" },
        "20 關全數過關：" + number(data.clear_score) + " 分"));

    chart.append(svg("path", { d: rows.map((row, index) => (index ? "L" : "M") + x(row.value) + " " + y(row.average)).join(""), class: "series" }));

    // 挑中的門檻：圓點加一句說明。點在圖的上緣時說明放左上方，才不會壓到右邊「過關」的說明和往下掉的線
    chart.append(svg("circle", { cx: x(chosen), cy: y(chosenRow.average), r: 5, class: "marker" }));
    const high = chosenRow.average > yMax * 0.6;
    chart.append(svg("text", { x: x(chosen) + (high ? -9 : 9), y: y(chosenRow.average) - 10, "text-anchor": high ? "end" : "start", class: "label" },
        // 選定的點在最上面時只標門檻值，分數看旁邊的虛線，免得和縱軸的「平均分數」擠在一起
        "選定 " + chosen + " " + unit + (high ? "" : "：平均 " + number(chosenRow.average) + " 分")));

    // 滑鼠或方向鍵指到哪個門檻，就顯示那個門檻的成績
    const hairline = svg("line", { y1: top, y2: top + plotHeight, class: "hairline" });
    const dot = svg("circle", { r: 4, class: "marker" });
    const hover = svg("g", { visibility: "hidden" });
    hover.append(hairline, dot);
    chart.append(hover);
    const tooltip = make("div", undefined, "tooltip");
    tooltip.hidden = true;
    let active = rows.indexOf(chosenRow);
    function point(index) {
        active = Math.max(0, Math.min(rows.length - 1, index));
        const row = rows[active];
        hairline.setAttribute("x1", x(row.value));
        hairline.setAttribute("x2", x(row.value));
        dot.setAttribute("cx", x(row.value));
        dot.setAttribute("cy", y(row.average));
        hover.setAttribute("visibility", "visible");
        tooltip.replaceChildren(make("strong", "平均 " + number(row.average) + " 分"),
            make("span", "門檻值 " + row.value + " " + unit), make("span", "20 關中過關 " + row.cleared + " 關"));
        tooltip.hidden = false;
        // 說明框跟著指到的位置移動，靠右邊時改放在左側，才不會超出圖
        const ratio = x(row.value) / width;
        tooltip.style.left = ratio * 100 + "%";
        tooltip.style.transform = ratio > 0.6 ? "translateX(calc(-100% - 12px))" : "translateX(12px)";
    }
    function leave() {
        hover.setAttribute("visibility", "hidden");
        tooltip.hidden = true;
    }
    chart.addEventListener("pointermove", (event) => {
        const box = chart.getBoundingClientRect();
        const value = first + ((event.clientX - box.left) / box.width * width - left) / plotWidth * (last - first);
        point(Math.round((value - first) / (last - first) * (rows.length - 1)));
    });
    chart.addEventListener("pointerleave", leave);
    chart.addEventListener("focus", () => point(active));
    chart.addEventListener("blur", leave);
    chart.addEventListener("keydown", (event) => {
        if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
        event.preventDefault();
        point(active + (event.key === "ArrowRight" ? 1 : -1));
    });
    figure.append(chart, tooltip);

    for (const row of rows) {
        const line = make("tr");
        line.append(make("td", row.value), make("td", number(row.average)), make("td", row.cleared + " / " + data.validation_levels.length));
        if (row.value === chosen) line.className = "winner";
        tableBody.append(line);
    }
}

drawChart(element("chart-distance"), data.tuning.distance, distance.value, "像素", element("table-distance"));
drawChart(element("chart-frames"), data.tuning.frames, frames.value, "幀", element("table-frames"));

/** 哪些門檻在驗證關卡全部過關。回傳 [最小的, 最大的]，一個都沒有就回傳 null */
function allClear(rows) {
    const values = rows.filter((row) => row.cleared === data.validation_levels.length).map((row) => row.value);
    return values.length === 0 ? null : [values[0], values.at(-1)];
}
const framesRange = allClear(data.tuning.frames);
const distanceRange = allClear(data.tuning.distance);
const distanceBest = data.tuning.distance.find((row) => row.value === distance.value);
const mostCleared = Math.max(...data.tuning.distance.map((row) => row.cleared));
element("thresholds-takeaway").textContent
    = (framesRange === null ? "依剩餘時間判斷的規則，沒有任何候選值能 20 關全數過關。"
        : "依剩餘時間判斷的規則，門檻值在 " + framesRange[0] + " 至 " + framesRange[1] + " 幀之間都能 20 關全數過關，取中間值 " + frames.value + " 幀。")
    + (distanceRange === null ? "依距離判斷的規則測試了 " + data.tuning.distance.length + " 個候選值，"
        + (mostCleared === 0 ? "沒有任何候選值能通過任何一關" : "最多只通過 " + mostCleared + " 關")
        + "；平均分數最高的是 " + distance.value + " 像素，平均 " + number(distanceBest.average) + " 分。"
        : "依距離判斷的規則，門檻值在 " + distanceRange[0] + " 至 " + distanceRange[1] + " 像素之間都能 20 關全數過關。");
