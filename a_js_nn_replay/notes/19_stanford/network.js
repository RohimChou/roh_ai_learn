// 第三章的畫面：把神經網路實驗的結果畫成圖、填進文字。
// 數字都來自 training/26_19_dino/train.py 算好的四個 JSON，這裡只做加總和平均，不重新訓練。
const load = async (name) => (await fetch(name)).json();
const [main, memory, speed, speedPilot] = await Promise.all(
    ["network.json", "network_memory.json", "network_speed_more.json", "network_speed.json"].map(load));

const GROUPS = { plain: "甲組", frames: "乙組" };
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
// 標題裡乙組的數字是這一張的重點，用紅字標出來
element("faster-question").append("乙組平均訓練 ", make("em", number(base.frames) + " 幀"), "達標，甲組需 " + number(base.plain) + " 幀");
element("faster-lead").textContent = "兩組各從頭訓練 " + base.count + " 次。圖中的折線每上升一格，代表多一次訓練達標。"
    + "乙組的折線較早到達頂端。";

function stat(list, label, value, unit) {
    const item = make("div");
    const figure = make("dd", value);
    figure.append(make("small", " " + unit));
    item.append(make("dt", label), figure);
    list.append(item);
}
stat(element("faster-stats"), "甲組平均達標幀數", number(base.plain), "幀");
stat(element("faster-stats"), "乙組平均達標幀數", number(base.frames), "幀");
stat(element("faster-stats"), "相同隨機種子下，乙組較早達標", base.earlier + " / " + base.count, "次");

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
    chart.setAttribute("aria-label", "階梯圖：訓練到某一幀時，" + count + " 次訓練中已有幾次達標。乙組比甲組早。用左右方向鍵可以逐點檢視。");
    for (const done of [0, 5, 10, 15, 20]) {
        chart.append(svg("line", { x1: left, x2: width - right, y1: y(done), y2: y(done), class: "grid" }));
        chart.append(svg("text", { x: left - 8, y: y(done) + 4, "text-anchor": "end", class: "tick" }, done));
    }
    chart.append(svg("text", { x: left - 8, y: top - 8, "text-anchor": "end", class: "tick" }, "次"));
    for (const frames of [0, 100000, 200000, 300000, 400000]) {
        chart.append(svg("text", { x: x(frames), y: height - bottom + 18, "text-anchor": "middle", class: "tick" },
            frames === 0 ? "0" : frames / 10000 + " 萬"));
    }
    chart.append(svg("text", { x: left + plotWidth / 2, y: height - 4, "text-anchor": "middle", class: "tick" }, "已訓練的幀數"));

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
        tip.show(x(frames) / width, ["訓練到 " + number(frames) + " 幀時",
            "甲組 " + learnedBy("plain", frames) + " 次已達標", "乙組 " + learnedBy("frames", frames) + " 次已達標"]);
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
element("unseen-question").append("在未見過的速度下，乙組平均過關 ", make("em", levels(unseen.frames.unseen) + " 關"),
    "，甲組為 " + levels(unseen.plain.unseen) + " 關");
element("unseen-lead").textContent = "訓練時，遊戲最高只加速到每幀 " + speed.slow_cap + " 像素；測試時，速度持續加到每幀 20 像素。"
    + "在訓練時出現過的速度下，兩組幾乎都是 20 關全數過關；到了未見過的速度，兩組才出現差距。";
stat(element("unseen-stats"), "甲組：" + unseen.plain.count + " 次訓練中 20 關全數過關", unseen.plain.all, "次");
stat(element("unseen-stats"), "乙組：" + unseen.frames.count + " 次訓練中 20 關全數過關", unseen.frames.all, "次");
stat(element("unseen-stats"), "乙組：20 關全數未過關", unseen.frames.none, "次");

/** 長條圖：兩種考試各兩根長條，高度是 20 關裡平均過幾關 */
function drawUnseen(figure, result) {
    const width = 640, height = 300, left = 44, right = 16, top = 26, bottom = 46;
    const plotWidth = width - left - right, plotHeight = height - top - bottom;
    const most = speed.test_levels.length, thick = 24, gap = 14;     // 兩根長條隔開一點，上面的數字才不會疊在一起
    const y = (value) => top + plotHeight - value / most * plotHeight;
    const exams = [
        { name: "訓練時出現過的速度（最高每幀 " + speed.slow_cap + " 像素）", key: "seen" },
        { name: "未見過的速度（持續加到每幀 20 像素）", key: "unseen" },
    ];
    const chart = svg("svg", { viewBox: "0 0 " + width + " " + height, role: "img" });
    chart.setAttribute("aria-label", "長條圖：在訓練時出現過的速度下，甲組平均過關 " + levels(result.plain.seen) + " 關、乙組 "
        + levels(result.frames.seen) + " 關。在未見過的速度下，甲組 " + levels(result.plain.unseen) + " 關、乙組 " + levels(result.frames.unseen) + " 關。");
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
            const show = () => tip.show((barX + thick) / width, [GROUPS[group] + "平均過關 " + levels(value) + " 關",
                exam.name, result[group].count + " 次訓練，每次測試 " + most + " 關"]);
            bar.addEventListener("pointerenter", show);
            bar.addEventListener("focus", show);
            bar.addEventListener("pointerleave", tip.hide);
            bar.addEventListener("blur", tip.hide);
        });
    });
    figure.append(chart);
}
drawUnseen(element("chart-unseen"), unseen);

for (const [label, key] of [["20 關全數過關", "all"], ["過關 1 至 19 關", "some"], ["20 關全數未過關", "none"]]) {
    const row = make("tr");
    row.append(make("td", label), make("td", unseen.plain[key] + " 次"), make("td", unseen.frames[key] + " 次"));
    element("table-unseen").append(row);
}
element("unseen-note").textContent = "圖中是 " + unseen.plain.count + " 個隨機種子的結果。本研究先以 " + pilot.plain.count
    + " 個種子進行前導實驗（甲組 " + levels(pilot.plain.unseen) + " 關、乙組 " + levels(pilot.frames.unseen) + " 關），差距不夠明確，因此另取一批新種子重新實驗。";

// ---------- 第 5 張：換別的設定 ----------

const settings = [
    { name: "基準設定", detail: "探索率逐步下降，回放記憶 5 萬筆", runs: original },
    { name: "探索率快速下降", detail: "訓練到第 5 萬幀即降至 1%", runs: main.runs.filter((run) => run.schedule === "fast") },
    { name: "探索率固定", detail: "全程維持 1%", runs: main.runs.filter((run) => run.schedule === "none") },
    { name: "回放記憶 5,000 筆", detail: "其餘與基準設定相同", runs: memory.runs.filter((run) => run.memory === 5000) },
    { name: "回放記憶 1,000 筆", detail: "其餘與基準設定相同", runs: memory.runs.filter((run) => run.memory === 1000) },
].map((setting) => ({ ...setting, ...summarize(setting.runs) }));

const everyTime = settings.every((setting) => setting.frames < setting.plain);
element("settings-question").textContent = "更換 " + settings.length + " 種訓練設定，"
    + (everyTime ? "乙組都比甲組早達標" : "乙組並非每一種都比甲組早達標");
element("settings-lead").textContent = "每一列是一種設定，兩個點分別是甲、乙兩組各訓練 " + settings[0].count + " 次的平均。點愈靠左，代表愈早達標。"
    + "以相同隨機種子比較，乙組較早達標的次數依序為 " + settings.map((setting) => setting.earlier).join("、") + " 次。";

/** 啞鈴圖：每一列一種設定，兩個點是甲和乙平均玩幾幀學會 */
function drawSettings(figure, rows) {
    const width = 980, rowHeight = 40, left = 250, right = 24, top = 8, bottom = 40;
    const height = top + rows.length * rowHeight + bottom, plotWidth = width - left - right;
    const most = 200000;
    const x = (frames) => left + frames / most * plotWidth;
    const chart = svg("svg", { viewBox: "0 0 " + width + " " + height, tabindex: 0, role: "img" });
    chart.setAttribute("aria-label", "啞鈴圖：" + rows.length + " 種設定下，甲、乙兩組的平均達標幀數。用上下方向鍵可以逐列檢視。");
    for (const frames of [0, 50000, 100000, 150000, 200000]) {
        chart.append(svg("line", { x1: x(frames), x2: x(frames), y1: top, y2: height - bottom, class: "grid" }));
        chart.append(svg("text", { x: x(frames), y: height - bottom + 18, "text-anchor": "middle", class: "tick" },
            frames === 0 ? "0" : frames / 10000 + " 萬"));
    }
    chart.append(svg("text", { x: left + plotWidth / 2, y: height - 4, "text-anchor": "middle", class: "tick" }, "平均達標幀數"));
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
    chart.append(svg("text", { x: x(rows[0].frames) - 12, y: first + 4, "text-anchor": "end", class: "label" }, "乙組"));
    chart.append(svg("text", { x: x(rows[0].plain) + 12, y: first + 4, class: "label" }, "甲組"));

    const tip = tooltipFor(figure);
    let active = 0;
    function point(index) {
        active = Math.max(0, Math.min(rows.length - 1, index));
        const row = rows[active];
        band.setAttribute("y", top + active * rowHeight);
        band.setAttribute("visibility", "visible");
        tip.show(x(row.plain) / width, [row.name, "甲組平均 " + number(row.plain) + " 幀",
            "乙組平均 " + number(row.frames) + " 幀", row.count + " 次中乙組較早 " + row.earlier + " 次"]);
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
    ["模型達標後的表現仍不穩定。", "達標後的各次評估中，乙組有 " + percent(base.framesSteady) + " 維持在 18 關以上，甲組有 " + percent(base.plainSteady)
        + "。本研究每 1 萬幀評估一次，並保留驗證成績最好的模型。"],
    ["在未見過的速度下，乙組並非每次都能過關。", unseen.frames.count + " 次訓練中，乙組有 " + unseen.frames.none
        + " 次 20 關全數未過關。相同的訓練方法，得到的模型表現並不一致。"],
    ["遊戲由本研究自行設計。", "本研究加入巨大的仙人掌，是為了使適合起跳的距離隨速度改變。換成其他遊戲，兩組的差距可能不同；本研究的分數也不能與 Stanford 專題直接比較。"],
    ["甲組最終也能達標。", "加入碰撞剩餘時間，只是使模型較快達標、較能適應未見過的速度，並不代表缺少這項輸入就無法達標。"],
    ["關卡並非完全獨立的樣本。", "關卡使用較簡單的亂數產生方式，相鄰關卡的仙人掌種類有規律。"],
]);

const rules = await load("rules.json");
const byId = Object.fromEntries(rules.players.map((player) => [player.id, player]));
element("conclusion-question").append("結論：預先提供碰撞剩餘時間，", make("em", "模型較快達標，也較能適應未見過的速度"));
points(element("conclusion-list"), [
    ["規則式基準：依剩餘時間判斷的規則過關，依距離判斷的規則無法過關。", "「剩餘時間小於 " + byId.frames.value + " 幀時起跳」在 20 關中過關 " + byId.frames.test.cleared
        + " 關。「距離小於 " + byId.distance.value + " 像素時起跳」在 20 關中過關 " + byId.distance.test.cleared + " 關。"],
    ["實驗一（學習速度）：加入碰撞剩餘時間後，模型較快達標。", "乙組平均訓練 " + number(base.frames) + " 幀達標，甲組需 " + number(base.plain)
        + " 幀。更換 " + settings.length + " 種訓練設定（實驗三），乙組仍較早達標。"],
    ["實驗二（未見過的速度）：乙組的表現較好。", "乙組平均過關 " + levels(unseen.frames.unseen) + " 關，甲組為 " + levels(unseen.plain.unseen)
        + " 關。20 關全數過關的次數，乙組有 " + unseen.frames.all + " 次，甲組有 " + unseen.plain.all + " 次（各訓練 " + unseen.plain.count + " 次）。"],
    ["未來工作。", "改善模型達標後的穩定性，並嘗試直接以畫面為輸入、不提供任何預先計算數值的模型。"],
]);
