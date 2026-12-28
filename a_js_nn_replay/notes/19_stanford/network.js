// 第三章的畫面：把神經網路實驗的結果畫成圖、填進文字。
// 數字都來自 training/26_19_dino/train.py 算好的四個 JSON，這裡只做加總和平均，不重新訓練。
const load = async (name) => (await fetch(name)).json();
const [main, memory, speed, speedPilot] = await Promise.all(
    ["network.json", "network_memory.json", "network_speed_more.json", "network_speed.json"].map(load));

const GROUPS = { plain: "甲", frames: "乙" };
const SVG = "http://www.w3.org/2000/svg";
const element = (id) => document.getElementById(id);
const number = (value) => value.toLocaleString("en-US", { maximumFractionDigits: 0 });
const levels = (value) => value.toFixed(1);     // 平均過幾關，留一位小數
const mean = (list) => list.reduce((total, value) => total + value, 0) / list.length;
const of = (runs, group) => runs.filter((run) => run.group === group);

function make(tag, text, className) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (className) node.className = className;
    return node;
}

function svg(tag, attributes, text) {
    const node = document.createElementNS(SVG, tag);
    for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
    if (text !== undefined) node.textContent = text;
    return node;
}

/** 圖上的說明框。show 傳入「在圖的橫向幾成的位置」和要顯示的幾行字，第一行會加粗 */
function tooltipFor(figure) {
    const box = make("div", undefined, "tooltip");
    box.hidden = true;
    figure.append(box);
    return {
        show(ratio, lines) {
            box.replaceChildren(make("strong", lines[0]), ...lines.slice(1).map((line) => make("span", line)));
            box.hidden = false;
            box.style.left = ratio * 100 + "%";
            // 靠右邊時改放在左側，才不會超出圖
            box.style.transform = ratio > 0.6 ? "translateX(calc(-100% - 12px))" : "translateX(12px)";
        },
        hide() { box.hidden = true; },
    };
}

/** 一批訓練的摘要：兩組各平均玩幾幀學會、同一個種子乙比較早的次數、學會後還穩的比例 */
function summarize(runs) {
    const result = { count: of(runs, "plain").length };
    for (const group of Object.keys(GROUPS)) {
        const mine = of(runs, group);
        result[group] = mean(mine.map((run) => run.reached));
        // 學會以後的每一次考試，有幾成還維持在及格線以上
        const later = mine.flatMap((run) => run.curve.filter((point) => point.frames > run.reached))
            .map((point) => point.cleared >= main.goal);
        result[group + "Steady"] = later.filter(Boolean).length / later.length;
    }
    const plain = of(runs, "plain"), frames = of(runs, "frames");
    result.earlier = plain.filter((run, index) => frames[index].reached < run.reached).length;
    return result;
}

// ---------- 第 3 張：誰學得快 ----------

const original = main.runs.filter((run) => run.schedule === "slow");    // 原本的設定：亂選慢慢降、記 5 萬筆
const base = summarize(original);
element("faster-question").textContent = "乙平均玩 " + number(base.frames) + " 幀就學會，甲要 " + number(base.plain) + " 幀";
element("faster-lead").textContent = "每一組都從頭訓練 " + base.count + " 次。圖上的線每往上一格，代表又有一次訓練學會了。"
    + "乙的線比較早爬到頂。";

function stat(list, label, value, unit) {
    const item = make("div");
    const figure = make("dd", value);
    figure.append(make("small", " " + unit));
    item.append(make("dt", label), figure);
    list.append(item);
}
stat(element("faster-stats"), "甲平均玩幾幀學會", number(base.plain), "幀");
stat(element("faster-stats"), "乙平均玩幾幀學會", number(base.frames), "幀");
stat(element("faster-stats"), "同一個亂數起點，乙比較早", base.earlier + " / " + base.count, "次");

/** 階梯圖：橫軸是已經玩了幾幀，縱軸是幾次訓練已經學會 */
function drawLearned(figure, runs) {
    const width = 640, height = 300, left = 44, right = 16, top = 22, bottom = 40;
    const plotWidth = width - left - right, plotHeight = height - top - bottom;
    const total = main.total_frames, count = of(runs, "plain").length;
    const x = (frames) => left + frames / total * plotWidth;
    const y = (done) => top + plotHeight - done / count * plotHeight;
    const reached = Object.fromEntries(Object.keys(GROUPS).map((group) =>
        [group, of(runs, group).map((run) => run.reached).sort((a, b) => a - b)]));
    const learnedBy = (group, frames) => reached[group].filter((value) => value <= frames).length;

    const chart = svg("svg", { viewBox: "0 0 " + width + " " + height, tabindex: 0, role: "img" });
    chart.setAttribute("aria-label", "階梯圖：玩到某一幀時，" + count + " 次訓練裡已經有幾次學會。乙比甲早。用左右方向鍵可以逐點看。");
    for (const done of [0, 5, 10, 15, 20]) {
        chart.append(svg("line", { x1: left, x2: width - right, y1: y(done), y2: y(done), class: "grid" }));
        chart.append(svg("text", { x: left - 8, y: y(done) + 4, "text-anchor": "end", class: "tick" }, done));
    }
    chart.append(svg("text", { x: left - 8, y: top - 8, "text-anchor": "end", class: "tick" }, "次"));
    for (const frames of [0, 100000, 200000, 300000, 400000]) {
        chart.append(svg("text", { x: x(frames), y: height - bottom + 18, "text-anchor": "middle", class: "tick" },
            frames === 0 ? "0" : frames / 10000 + " 萬"));
    }
    chart.append(svg("text", { x: left + plotWidth / 2, y: height - 4, "text-anchor": "middle", class: "tick" }, "已經玩了幾幀"));

    for (const group of Object.keys(GROUPS)) {
        let path = "M" + x(0) + " " + y(0);
        reached[group].forEach((frames, index) => { path += "H" + x(frames) + "V" + y(index + 1); });
        chart.append(svg("path", { d: path + "H" + x(total), class: "series " + group }));
        // 在線爬到一半的地方標上組別，乙標在線的左邊、甲標在右邊，兩個名字才不會疊在一起
        const middle = reached[group][count / 2 - 1];
        chart.append(svg("text", { x: x(middle) + (group === "frames" ? -8 : 8), y: y(count / 2) + 4,
            "text-anchor": group === "frames" ? "end" : "start", class: "label" }, GROUPS[group]));
    }

    const hairline = svg("line", { y1: top, y2: top + plotHeight, class: "hairline", visibility: "hidden" });
    chart.append(hairline);
    const tip = tooltipFor(figure);
    let active = 10;    // 目前指到第幾個 1 萬幀
    function point(index) {
        active = Math.max(0, Math.min(total / main.check_every, index));
        const frames = active * main.check_every;
        hairline.setAttribute("x1", x(frames));
        hairline.setAttribute("x2", x(frames));
        hairline.setAttribute("visibility", "visible");
        tip.show(x(frames) / width, ["玩到 " + number(frames) + " 幀時",
            "甲 " + learnedBy("plain", frames) + " 次已經學會", "乙 " + learnedBy("frames", frames) + " 次已經學會"]);
    }
    function leave() {
        hairline.setAttribute("visibility", "hidden");
        tip.hide();
    }
    chart.addEventListener("pointermove", (event) => {
        const box = chart.getBoundingClientRect();
        const frames = ((event.clientX - box.left) / box.width * width - left) / plotWidth * total;
        point(Math.round(frames / main.check_every));
    });
    chart.addEventListener("pointerleave", leave);
    chart.addEventListener("focus", () => point(active));
    chart.addEventListener("blur", leave);
    chart.addEventListener("keydown", (event) => {
        if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
        event.preventDefault();
        point(active + (event.key === "ArrowRight" ? 1 : -1));
    });
    figure.append(chart);
}
drawLearned(element("chart-faster"), original);

{
    const plain = of(original, "plain"), frames = of(original, "frames");
    plain.forEach((run, index) => {
        const row = make("tr");
        row.append(make("td", "第 " + run.seed + " 次"), make("td", number(run.reached)), make("td", number(frames[index].reached)),
            make("td", number(run.reached - frames[index].reached)));
        element("table-faster").append(row);
    });
}

// ---------- 第 4 張：沒看過的速度 ----------

/** 一批訓練在「練習過的速度」和「沒看過的速度」各平均過幾關，以及幾次全過、幾次一關都沒過 */
function generalize(runs) {
    const result = {};
    for (const group of Object.keys(GROUPS)) {
        const mine = of(runs, group);
        const full = mine.map((run) => run.test_full.cleared);
        result[group] = {
            count: mine.length,
            seen: mean(mine.map((run) => run.test.cleared)),
            unseen: mean(full),
            all: full.filter((cleared) => cleared === speed.test_levels.length).length,
            none: full.filter((cleared) => cleared === 0).length,
        };
        result[group].some = mine.length - result[group].all - result[group].none;
    }
    return result;
}
const unseen = generalize(speed.runs);
const pilot = generalize(speedPilot.runs);
element("unseen-question").textContent = "沒看過的速度下，乙平均過 " + levels(unseen.frames.unseen)
    + " 關，甲只過 " + levels(unseen.plain.unseen) + " 關";
element("unseen-lead").textContent = "練習時遊戲最快只加到每幀 " + speed.slow_cap + " 像素。考試時速度一路加到 20。"
    + "在練習過的速度下兩組幾乎都是 20 關全過，換成沒看過的速度才分出高下。";
stat(element("unseen-stats"), "甲：" + unseen.plain.count + " 次訓練裡 20 關全過", unseen.plain.all, "次");
stat(element("unseen-stats"), "乙：" + unseen.frames.count + " 次訓練裡 20 關全過", unseen.frames.all, "次");
stat(element("unseen-stats"), "乙一關都沒過", unseen.frames.none, "次");

/** 長條圖：兩種考試各兩根長條，高度是 20 關裡平均過幾關 */
function drawUnseen(figure, result) {
    const width = 640, height = 300, left = 44, right = 16, top = 26, bottom = 46;
    const plotWidth = width - left - right, plotHeight = height - top - bottom;
    const most = speed.test_levels.length, thick = 24, gap = 14;     // 兩根長條隔開一點，上面的數字才不會疊在一起
    const y = (value) => top + plotHeight - value / most * plotHeight;
    const exams = [
        { name: "練習過的速度（最快每幀 " + speed.slow_cap + " 像素）", key: "seen" },
        { name: "沒看過的速度（一路加到每幀 20 像素）", key: "unseen" },
    ];
    const chart = svg("svg", { viewBox: "0 0 " + width + " " + height, role: "img" });
    chart.setAttribute("aria-label", "長條圖：在練習過的速度下，甲平均過 " + levels(result.plain.seen) + " 關、乙 "
        + levels(result.frames.seen) + " 關。在沒看過的速度下，甲 " + levels(result.plain.unseen) + " 關、乙 " + levels(result.frames.unseen) + " 關。");
    for (const value of [0, 5, 10, 15, 20]) {
        chart.append(svg("line", { x1: left, x2: width - right, y1: y(value), y2: y(value), class: "grid" }));
        chart.append(svg("text", { x: left - 8, y: y(value) + 4, "text-anchor": "end", class: "tick" }, value));
    }
    chart.append(svg("text", { x: left - 8, y: top - 10, "text-anchor": "end", class: "tick" }, "關"));
    const tip = tooltipFor(figure);
    exams.forEach((exam, examIndex) => {
        const center = left + plotWidth * (examIndex + 0.5) / exams.length;
        chart.append(svg("text", { x: center, y: height - bottom + 20, "text-anchor": "middle", class: "name" }, exam.name));
        Object.keys(GROUPS).forEach((group, groupIndex) => {
            const value = result[group][exam.key];
            const barX = center + (groupIndex === 0 ? -thick - gap / 2 : gap / 2);
            // 長條的上緣是圓角，底部貼齊橫軸
            const barTop = y(value), base = y(0), radius = Math.min(4, (base - barTop) / 2);
            const bar = svg("path", { class: "bar " + group, tabindex: 0,
                d: "M" + barX + " " + base + "V" + (barTop + radius) + "q0 " + -radius + " " + radius + " " + -radius
                    + "h" + (thick - radius * 2) + "q" + radius + " 0 " + radius + " " + radius + "V" + base + "Z" });
            chart.append(bar);
            chart.append(svg("text", { x: barX + thick / 2, y: barTop - 6, "text-anchor": "middle", class: "label" }, levels(value)));
            const show = () => tip.show((barX + thick) / width, [GROUPS[group] + "平均過 " + levels(value) + " 關",
                exam.name, result[group].count + " 次訓練，每次考 " + most + " 關"]);
            bar.addEventListener("pointerenter", show);
            bar.addEventListener("focus", show);
            bar.addEventListener("pointerleave", tip.hide);
            bar.addEventListener("blur", tip.hide);
        });
    });
    figure.append(chart);
}
drawUnseen(element("chart-unseen"), unseen);

for (const [label, key] of [["20 關全過", "all"], ["過了 1 到 19 關", "some"], ["一關都沒過", "none"]]) {
    const row = make("tr");
    row.append(make("td", label), make("td", unseen.plain[key] + " 次"), make("td", unseen.frames[key] + " 次"));
    element("table-unseen").append(row);
}
element("unseen-note").textContent = "先用 " + pilot.plain.count + " 個亂數起點試跑（甲平均 " + levels(pilot.plain.unseen) + " 關、乙 "
    + levels(pilot.frames.unseen) + " 關），差距不夠明確，所以換 " + unseen.plain.count + " 個沒用過的亂數起點再做一次。圖上是後面這 "
    + unseen.plain.count + " 次。每次考 20 關。";

// ---------- 第 5 張：換別的設定 ----------

const settings = [
    { name: "原本的設定", detail: "亂選慢慢降，最多記 5 萬筆經驗", runs: original },
    { name: "亂選很快降", detail: "玩到第 5 萬幀就降到 1%", runs: main.runs.filter((run) => run.schedule === "fast") },
    { name: "亂選不降", detail: "從頭到尾都是 1%", runs: main.runs.filter((run) => run.schedule === "none") },
    { name: "只記 5,000 筆經驗", detail: "其他和原本的設定相同", runs: memory.runs.filter((run) => run.memory === 5000) },
    { name: "只記 1,000 筆經驗", detail: "其他和原本的設定相同", runs: memory.runs.filter((run) => run.memory === 1000) },
].map((setting) => ({ ...setting, ...summarize(setting.runs) }));

const everyTime = settings.every((setting) => setting.frames < setting.plain);
element("settings-question").textContent = "換了 " + settings.length + " 種設定，"
    + (everyTime ? "乙每一種都比甲早學會" : "乙不是每一種都比甲早學會");
element("settings-lead").textContent = "每一列是一種設定，兩個點是甲和乙各訓練 " + settings[0].count + " 次的平均。點愈靠左，代表愈早學會。"
    + "同一個亂數起點比，乙比較早的次數依序是 " + settings.map((setting) => setting.earlier).join("、") + " 次。";

/** 啞鈴圖：每一列一種設定，兩個點是甲和乙平均玩幾幀學會 */
function drawSettings(figure, rows) {
    const width = 980, rowHeight = 40, left = 250, right = 24, top = 8, bottom = 40;
    const height = top + rows.length * rowHeight + bottom, plotWidth = width - left - right;
    const most = 200000;
    const x = (frames) => left + frames / most * plotWidth;
    const chart = svg("svg", { viewBox: "0 0 " + width + " " + height, tabindex: 0, role: "img" });
    chart.setAttribute("aria-label", "啞鈴圖：" + rows.length + " 種設定下，甲和乙各平均玩幾幀學會。用上下方向鍵可以逐列看。");
    for (const frames of [0, 50000, 100000, 150000, 200000]) {
        chart.append(svg("line", { x1: x(frames), x2: x(frames), y1: top, y2: height - bottom, class: "grid" }));
        chart.append(svg("text", { x: x(frames), y: height - bottom + 18, "text-anchor": "middle", class: "tick" },
            frames === 0 ? "0" : frames / 10000 + " 萬"));
    }
    chart.append(svg("text", { x: left + plotWidth / 2, y: height - 4, "text-anchor": "middle", class: "tick" }, "平均玩幾幀學會"));
    const band = svg("rect", { x: 0, width, height: rowHeight, class: "band", visibility: "hidden" });
    chart.append(band);
    rows.forEach((row, index) => {
        const middle = top + (index + 0.5) * rowHeight;
        chart.append(svg("text", { x: 0, y: middle - 2, class: "label" }, row.name));
        chart.append(svg("text", { x: 0, y: middle + 14, class: "tick" }, row.detail));
        chart.append(svg("line", { x1: x(row.frames), x2: x(row.plain), y1: middle, y2: middle, class: "link" }));
        for (const group of Object.keys(GROUPS)) {
            chart.append(svg("circle", { cx: x(row[group]), cy: middle, r: 6, class: "marker " + group }));
        }
    });
    // 第一列直接標出兩個點是誰，其他列靠顏色和上方的圖例
    const first = top + rowHeight / 2;
    chart.append(svg("text", { x: x(rows[0].frames) - 12, y: first + 4, "text-anchor": "end", class: "label" }, "乙"));
    chart.append(svg("text", { x: x(rows[0].plain) + 12, y: first + 4, class: "label" }, "甲"));

    const tip = tooltipFor(figure);
    let active = 0;
    function point(index) {
        active = Math.max(0, Math.min(rows.length - 1, index));
        const row = rows[active];
        band.setAttribute("y", top + active * rowHeight);
        band.setAttribute("visibility", "visible");
        tip.show(x(row.plain) / width, [row.name, "甲平均 " + number(row.plain) + " 幀",
            "乙平均 " + number(row.frames) + " 幀", row.count + " 次裡乙比較早 " + row.earlier + " 次"]);
    }
    function leave() {
        band.setAttribute("visibility", "hidden");
        tip.hide();
    }
    chart.addEventListener("pointermove", (event) => {
        const box = chart.getBoundingClientRect();
        point(Math.floor(((event.clientY - box.top) / box.height * height - top) / rowHeight));
    });
    chart.addEventListener("pointerleave", leave);
    chart.addEventListener("focus", () => point(active));
    chart.addEventListener("blur", leave);
    chart.addEventListener("keydown", (event) => {
        if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
        event.preventDefault();
        point(active + (event.key === "ArrowDown" ? 1 : -1));
    });
    figure.append(chart);
}
drawSettings(element("chart-settings"), settings);

const percent = (share) => Math.round(share * 100) + "%";
for (const setting of settings) {
    const row = make("tr");
    row.append(make("td", setting.name), make("td", number(setting.plain)), make("td", number(setting.frames)),
        make("td", setting.earlier + " 次"), make("td", percent(setting.plainSteady)), make("td", percent(setting.framesSteady)));
    element("table-settings").append(row);
}

// ---------- 第 6、7 張：限制和結論 ----------

function points(list, items) {
    for (const [title, detail] of items) {
        const item = make("li");
        item.append(make("b", title), make("span", detail));
        list.append(item);
    }
}
points(element("limits-list"), [
    ["學會以後還是會忽好忽壞。", "學會之後的每次考試，乙有 " + percent(base.framesSteady) + " 維持在 18 關以上，甲有 " + percent(base.plainSteady)
        + "。我們是每 1 萬幀考一次，留下考最好的那一版。"],
    ["換到沒看過的速度，乙也不是每次都撐得住。", unseen.frames.count + " 次訓練裡，乙有 " + unseen.frames.none
        + " 次一關都沒過。同樣的做法，練出來的模型有時會、有時不會。"],
    ["遊戲是我們自己設計的。", "巨大的仙人掌是為了讓「該在多遠起跳」跟著速度變才加的。換一個遊戲，差距可能不同，也不能和 Stanford 的分數直接比。"],
    ["甲最後也學得會。", "多給一個數字只是讓牠比較快學會、比較撐得住新速度，不代表少了這個數字就學不會。"],
    ["關卡不算完全獨立的抽樣。", "關卡的亂數算法比較簡單，相鄰關卡的仙人掌種類會有規律。"],
]);

const rules = await load("rules.json");
const byId = Object.fromEntries(rules.players.map((player) => [player.id, player]));
element("conclusion-question").textContent = "先幫模型算好「還剩幾幀」，學得更快，也更撐得住新速度";
points(element("conclusion-list"), [
    ["不用訓練的規則：看時間的過關，看距離的過不了。", "「剩不到 " + byId.frames.value + " 幀就跳」20 關過 " + byId.frames.test.cleared
        + " 關。「不到 " + byId.distance.value + " 像素就跳」20 關過 " + byId.distance.test.cleared + " 關。"],
    ["神經網路自己學：多讀「還剩幾幀」，比較快學會。", "乙平均玩 " + number(base.frames) + " 幀學會，甲要 " + number(base.plain)
        + " 幀。換 " + settings.length + " 種設定都一樣。"],
    ["換到沒看過的速度：乙比較撐得住。", "乙平均過 " + levels(unseen.frames.unseen) + " 關，甲過 " + levels(unseen.plain.unseen)
        + " 關。20 關全過的次數是乙 " + unseen.frames.all + " 次、甲 " + unseen.plain.all + " 次（各訓練 " + unseen.plain.count + " 次）。"],
    ["下一步。", "讓模型學會以後不要忽好忽壞，再試試直接看畫面、不給任何算好的數字的模型。"],
]);
