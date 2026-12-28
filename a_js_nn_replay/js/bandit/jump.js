import { createPlayback } from "./playback.js";
import { highlight } from "./highlight.js";

const get = (id) => document.getElementById(id);
const actions = { run: "繼續跑", jump: "跳" };
const models = { coarse: "甲", fine: "乙" };
const names = { coarse: "甲", fine: "乙", tiny: "丙" };
const data = await fetch("training/26_18a_jump/replay.json").then(response => response.json());
// 重播檔每一步是一列數字，這裡照 fields 的順序換成有名字的欄位。
for (const key of Object.keys(models)) {
    for (const mode of ["learn", "demo"]) {
        data[key][mode] = data[key][mode].map(values => Object.fromEntries(data.fields.map((field, index) => [field, values[index]])));
    }
}
const episodes = data.fine.learn.at(-1).episode;
// 跑道畫出 −0.5 到 6 公尺。障礙物跳過以後會到恐龍身後，所以左邊多留半公尺。
const LEFT = -50;
const RIGHT = data.start[1];
// 兩台機器人每局走的步數不同，所以各自記住看到第幾步。
const steps = { coarse: { learn: 0, demo: 0 }, fine: { learn: 0, demo: 0 } };
let mode = new URLSearchParams(location.search).get("mode") === "demo" ? "demo" : "learn";
let method = "coarse";
let when = "after";
const player = createPlayback(get("playback"), (step, advance) => {
    if (advance) when = "after";
    steps[method][mode] = step;
    render();
}, data.coarse.learn.length);

// 負數改用全形減號，和算式裡的減號一致。
const show = (value) => String(value).replace("-", "−");
// 程式用公分記距離，畫面換成公尺。例：223 → 2.23。
const meters = (distance) => show((distance / 100).toFixed(2));
const place = (distance) => 100 * (distance - LEFT) / (RIGHT - LEFT) + "%";
const rowOf = (key, distance) => Math.floor(distance / data.widths[key]);
// 這一列涵蓋哪一段距離。例：甲的第 2 列是「2 到 3 公尺」。
const label = (key, index) => `${index * data.widths[key] / 100} 到 ${(index + 1) * data.widths[key] / 100} 公尺`;
// 恐龍在地上時障礙物至少在 1.5 公尺外，所以更近的列用不到。
const usedRows = (key) => [...Array(RIGHT / data.widths[key]).keys()].filter(index => (index + 1) * data.widths[key] > data.too_close);

// 回傳這一步是該局的第幾步。
function walked(frames, step) {
    const { episode } = frames[step - 1];
    let count = 0;
    for (let index = step - 1; index >= 0 && frames[index].episode === episode; index--) count++;
    return count;
}

// 從空白的表開始，把前 count 步的更新依序寫回去，得到那個時間點的表。
function tableAt(key, count) {
    const table = data[key].table.map(() => ({ run: 0, jump: 0 }));
    for (const frame of data[key].learn.slice(0, count)) table[rowOf(key, frame.distance)][frame.action] = frame.new;
    return table;
}

// 把一列估計寫成「繼續跑 3.75 分、跳 −1.32 分」。
function describe(row) {
    return Object.entries(row).map(([action, value]) => `${actions[action]} ${show(value)} 分`).join("、");
}

// 跳轉按鈕依序帶讀者看這幾個關鍵時刻。
function moments(frames) {
    const find = (text, test) => ({ label: text, step: frames.findIndex(test) + 1 });
    return [
        find("看第一次跳過障礙", frame => frame.outcome === "clear"),
        find("看第一次沒跳就撞上", frame => frame.action === "run" && frame.outcome === "hit"),
        find("看第一次太早跳", frame => frame.action === "jump" && frame.outcome === "hit"),
        { label: "看練習的最後一步", step: frames.length },
    ].filter(moment => moment.step).sort((left, right) => left.step - right.step);
}

function seek(nextMode, step) {
    player.pause();
    mode = nextMode;
    steps[method][mode] = step;
    when = "after";
    render();
}

function segment(key, value, change) {
    for (const button of document.querySelectorAll(`[data-${key}]`)) {
        const option = button.dataset[key];
        button.setAttribute("aria-pressed", option === value);
        button.onclick = () => {
            player.pause();
            change(option);
            render();
        };
    }
}

// 畫出同一格每次更新後的分數。橫軸是這一格第幾次更新，縱軸從 −11 到 10 分。
function drawHistory(frames, step, frame, cell) {
    const row = rowOf(method, frame.distance);
    const same = (item) => rowOf(method, item.distance) === row && item.action === frame.action;
    const all = frames.filter(same);
    const seen = frames.slice(0, step).filter(same);
    const x = (index) => 28 + 264 * index / Math.max(1, all.length);
    const y = (value) => 55 - 4.5 * value;
    const points = [[0, 0], ...seen.map((item, index) => [index + 1, item.new])].map(([index, value]) => `${x(index).toFixed(1)},${y(value).toFixed(1)}`).join(" ");
    get("history-title").textContent = `${cell}的分數怎麼變？`;
    get("chart").innerHTML = `
        <line class="zero" x1="28" x2="292" y1="${y(0)}" y2="${y(0)}"/>
        <polyline class="line" points="${points}"/>
        <text x="2" y="${y(10) + 3}">10</text><text x="2" y="${y(0) + 3}">0</text><text x="2" y="${y(-10) + 3}">−10</text>`;
    // 同一列選同一個動作，結果是不是每次都一樣？這是甲和乙最大的差別。
    const count = (outcome) => seen.filter(item => item.outcome === outcome).length;
    const results = [[count("clear"), "次跳過"], [count("hit"), "次撞上"], [count(null), "次這一局還沒結束"]]
        .filter(([times]) => times).map(([times, text]) => `${times} ${text}`).join("，");
    get("history-note").textContent = `${models[method]}到這一步為止在這一列選了 ${seen.length} 次${actions[frame.action]}：${results}。` +
        `練習 ${episodes} 局一共會選 ${all.length} 次。`;
}

function render() {
    const learning = mode === "learn";
    const frames = data[method][mode];
    const step = steps[method][mode];
    const model = models[method];
    // 第 0 步只讀第一筆的起始距離，恐龍還沒選動作。
    const frame = frames[Math.max(0, step - 1)];
    const { distance, action, reason, episode, reward, outcome, old, next_distance: following, next_best: nextBest } = frame;
    const ended = outcome !== null;
    const row = rowOf(method, distance);
    const nextRow = rowOf(method, following);
    const rowName = `「${label(method, row)}」`;
    const cell = `${rowName}這一列的「${actions[action]}」`;
    const before = learning ? tableAt(method, Math.max(0, step - 1)) : data[method].table;
    const after = learning ? tableAt(method, step) : data[method].table;
    const values = step ? (when === "after" ? after : before) : before;
    const target = Math.round(1000 * (reward + (ended ? 0 : data.discount * nextBest))) / 1000;
    const score = frames.slice(0, step).filter(item => item.episode === episode).reduce((sum, item) => sum + item.reward, 0);
    player.render(step, frames.length);
    segment("mode", mode, value => { mode = value; when = "after"; });
    segment("method", method, value => { method = value; when = "after"; });
    segment("when", when, value => { when = value; });
    get("intro").textContent = learning
        ? `按「播放」連續看 ${episodes} 局，或按「下一步」慢慢看。右邊的按鈕可以直接跳到關鍵的那一步。`
        : `兩台機器人都已練習 ${episodes} 局。這次兩台遇到同樣的起始距離，只查表，不探索，也不改表。`;
    get("step").innerHTML = `${learning ? "練習" : "測試"}第 <b>${episode}</b> / ${learning ? episodes : frames.at(-1).episode} 局　本局已選 <b>${step ? walked(frames, step) : 0}</b> 次`;
    get("score").textContent = show(step ? score : 0);
    get("progress").style.width = 100 * step / frames.length + "%";
    // 跑道：每一段下面的大字是表上這一列目前分數最高的動作。
    // 恐龍跳過以後，障礙物畫在恐龍身後。其他時候照這一步結束時的距離畫。
    const cleared = step && outcome === "clear";
    const shown = cleared ? LEFT + 12 : step ? following : distance;
    const hereRow = step ? (ended ? -1 : nextRow) : row;
    get("runway").innerHTML =
        `<div class="dino ${step && action === "jump" ? "air" : ""}" style="left:${place(0)}"><span>🦖</span></div>` +
        (step ? `<div class="cactus ghost" style="left:${place(distance)}">🌵</div>` : "") +
        `<div class="cactus" style="left:${place(shown)}">${step && outcome === "hit" ? "💥" : "🌵"}</div>` +
        `<div class="distance ${cleared ? "low" : ""}" style="left:${place(shown)}">${cleared ? "跳過了" : meters(shown) + " 公尺"}</div>` +
        `<div class="ground"></div>` +
        usedRows(method).map(index => {
            const width = data.widths[method];
            const estimates = values[index];
            const top = estimates.run === estimates.jump ? "—" : estimates.jump > estimates.run ? "跳" : "跑";
            return `<div class="segment-box ${index === hereRow ? "here" : ""}" style="left:${place(index * width)};width:${100 * width / (RIGHT - LEFT)}%">` +
                `${index * width / 100}–${(index + 1) * width / 100}<b>${top}</b></div>`;
        }).join("") +
        `<div class="window" style="left:${place(data.too_close)};width:${100 * (data.passed + data.air * data.speed - data.too_close) / (RIGHT - LEFT)}%"></div>`;
    // 落地或靠近以後發生什麼事，以及這一步拿幾分。
    // 跳一次花 2 格畫面，障礙物靠近 2 公尺。繼續跑只花 1 格畫面。
    const airborne = `恐龍在空中 ${data.air} 格畫面，障礙物靠近 ${data.air * data.speed / 100} 公尺。`;
    const result = action === "jump"
        ? airborne + (outcome === "clear" ? `恐龍落地時障礙物已經在腳下，跳過障礙。這一步得 ${reward} 分（跳過得 10 分，這一跳扣 1 分）。`
            : outcome === "hit" ? `恐龍太早跳，落地時障礙物只剩 ${meters(following)} 公尺，來不及再跳，撞上障礙。這一步扣 ${-reward} 分（撞上扣 10 分，這一跳扣 1 分）。`
            : `恐龍落地時障礙物還在 ${meters(following)} 公尺外。這一跳扣 1 分。`)
        : (outcome === "hit" ? `障礙物靠近到 ${meters(following)} 公尺，恐龍來不及跳，撞上障礙。這一步扣 10 分。`
            : `障礙物靠近到 ${meters(following)} 公尺。這一步得 0 分。`);
    get("caption").textContent = !step
        ? `這一局障礙物從 ${meters(distance)} 公尺外出發。${model}只知道它落在${rowName}這一段。`
        : `障礙物在 ${meters(distance)} 公尺時，${model}選${actions[action]}。${result}`;
    get("title").textContent = `${model}的表記著什麼？`;
    get("when").hidden = !learning || !step;
    get("values").innerHTML = usedRows(method).map(index => `<tr><td>${label(method, index)}</td>` + Object.keys(actions).map(key => {
        const changed = step && index === row && key === action;
        const read = step && learning && !ended && index === nextRow && values[index][key] === nextBest;
        return `<td class="${changed ? "focus" : read ? "read" : ""}">${show(values[index][key])}</td>`;
    }).join("") + "</tr>").join("");
    get("guide").textContent = !step
        ? (learning ? `${model}從空白的表開始，每格都記著 0 分。${model}每 ${data.widths[method] / 100} 公尺切一段，分數表用到 ${usedRows(method).length} 列。` : `這張表保留第 ${episodes} 局結束時的估計。`)
        : !learning ? `淡色格是${model}這一步選的${cell}。測試時${model}只查表，不改表。`
        : `淡色格是${model}這一步改的${cell}，更新前記著 ${show(old)} 分，更新後記著 ${show(frame.new)} 分。` +
            (ended ? "" : `框起來的是下一列「${label(method, nextRow)}」最高的估計。`);
    const sees = `${meters(distance)} 公尺落在${rowName}這一列，這一列記著${describe(before[row])}`;
    get("action").textContent = !step ? `${model}看不到 ${meters(distance)} 這個數字，只知道障礙物落在${rowName}這一段。`
        : reason === "explore" ? `${model}這次探索，不看表，隨機選到${actions[action]}。`
        : reason === "tie" ? `${sees}，兩個動作一樣高，${model}隨機選到${actions[action]}。`
        : `${sees}，${model}選分數最高的${actions[action]}。`;
    get("formula").innerHTML = !step ? `${rowName}這一列記著${describe(before[row])}`
        : !learning ? `${model}出發前估${cell}值 ${show(old)} 分，這一步實拿 ${show(reward)} 分`
        : (ended ? `目標 = 這一步實拿 = ${show(target)} 分` : `目標 = ${show(reward)} + ${data.discount} × ${show(nextBest)} = ${show(target)} 分`) +
            `<br>新估計 = ${show(old)} + ${data.step_size} × (${show(target)} − ${old < 0 ? `(${show(old)})` : old}) = ${show(frame.new)} 分`;
    get("reason").textContent = !learning ? "測試時機器人不探索，每一步都選表上最高分的動作。"
        : !step ? "按右邊的按鈕可以直接跳到關鍵的那一步。"
        : (ended ? `${model}這一局結束，沒有下一列可查，目標就是這一步實拿的分數。`
            : `${meters(following)} 公尺落在「${label(method, nextRow)}」這一列，這一列記著${describe(before[nextRow])}，最高是 ${show(nextBest)} 分。`) +
            `${model}的步長是 ${data.step_size}，只把${cell}往目標修正一成，新估計四捨五入到小數第二位。`;
    // 同一列、同一個動作，之前的結果和這次相反時，把兩次並排寫出來。這是切太粗才會發生的事。
    const opposite = learning && step && ended ? frames.slice(0, step - 1).findLast(item =>
        rowOf(method, item.distance) === row && item.action === action && item.outcome && item.outcome !== outcome) : null;
    const outcomes = { clear: "跳過", hit: "撞上" };
    get("clash").hidden = !opposite;
    if (opposite) {
        get("clash").textContent = `${model}第 ${opposite.episode} 局在 ${meters(opposite.distance)} 公尺選${actions[action]}，結果${outcomes[opposite.outcome]}。` +
            `這次在 ${meters(distance)} 公尺選${actions[action]}，結果${outcomes[outcome]}。${model}分不出這兩個距離，兩種結果都記在${cell}這一格。`;
    }
    get("history").hidden = !learning || !step;
    if (learning && step) drawHistory(frames, step, frame, cell);
    // 跳轉按鈕依序帶讀者看關鍵時刻，最後進入測試。
    const jump = get("continue");
    const upcoming = learning ? moments(data[method].learn).find(moment => moment.step > step) : null;
    if (upcoming) {
        jump.textContent = upcoming.label;
        jump.onclick = () => seek("learn", upcoming.step);
    } else if (learning) {
        jump.textContent = "看學完後的測試";
        jump.onclick = () => seek("demo", 1);
    } else {
        jump.textContent = "回看練習的最後一步";
        jump.onclick = () => seek("learn", data[method].learn.length);
    }
    get("leap").hidden = !learning;
    get("episode").max = episodes;
    get("episode").onchange = (event) => {
        const wanted = Math.min(episodes, Math.max(1, Number(event.target.value) || 1));
        seek("learn", data[method].learn.findIndex(item => item.episode === wanted) + 1);
    };
    get("reset").onclick = () => seek(mode, 0);
    get("tests").hidden = learning;
    for (const item of [...get("results").rows, ...get("curves").rows]) item.classList.toggle("focus", item.dataset.method === method);
    document.querySelector(".walkthrough").hidden = !learning || !step;
    if (learning && step) showCode(frame, model, cell, target, before);
}

// 註解和呼叫參數直接讀取同一筆重播，避免切換模型後仍顯示另一個算例。
function showCode({ distance, action, old, reward, outcome, next_distance: following, next_best: nextBest, new: result }, model, cell, target, before) {
    const ended = outcome !== null;
    const width = data.widths[method];
    const row = rowOf(method, distance);
    const nextRow = rowOf(method, following);
    const lines = [
        ["", "training/26_18a_jump/main.py 第 37–39 行的 row_of 找出要查哪一列，第 71–76 行的 update_value 計算新估計。"],
        ["int rowOf(int distance, int width) {", `${model}每 ${width} 公分切一段。`],
        ["    return distance / width;", `${distance} ÷ ${width} 去掉小數是 ${row}，也就是「${label(method, row)}」這一列。`],
        ["}", ""],
        ["double updateValue(double old, int reward,", `${cell}原本記著 ${show(old)} 分，這步實拿 ${show(reward)} 分。`, "gap"],
        ["    Double nextBest, double discount, double stepSize) {", "程式用 null 表示這一局結束。"],
        ["    double target = reward;", `目標先取這步的 ${show(reward)} 分。`],
        ["    if (nextBest != null) {", ended ? `${model}這一局結束，跳過下一行。` : `下一列最高記著 ${show(nextBest)} 分。`],
        ["        target += discount * nextBest;", ended ? "" : `目標變成 ${show(reward)} + ${data.discount} × ${show(nextBest)} = ${show(target)}。`],
        ["    }", ""],
        ["    return old + stepSize * (target - old);", `${model}只修正一成：${show(old)} + ${data.step_size} × (${show(target)} − ${old < 0 ? `(${show(old)})` : old}) = ${show(result)}。`, "active"],
        ["}", ""],
        [`double old = table[rowOf(${distance}, ${width})].${action};`, `${model}讀出第 ${row} 列的「${actions[action]}」。`, "gap"],
        [ended ? "Double nextBest = null;" : `Double nextBest = max(table[rowOf(${following}, ${width})]);`,
            ended ? `恐龍${outcome === "clear" ? "跳過障礙" : "撞上障礙"}，沒有下一列。` : `障礙物靠近到 ${following} 公分，第 ${nextRow} 列記著${describe(before[nextRow])}。`],
        [`updateValue(${old}, ${reward}, nextBest, ${data.discount}, ${data.step_size});`, "程式代入這一步的紀錄。"],
        ["", `→ 函式回傳 ${show(result)}，${model}把 ${show(result)} 寫回${cell}。`],
    ];
    get("learning-code").replaceChildren();
    for (const [source, note, mark = ""] of lines) {
        const line = document.createElement("span");
        line.className = `code-line ${mark}`;
        if (source) line.append(highlight(source));
        if (note) {
            const comment = document.createElement("span");
            comment.className = "comment";
            comment.textContent = "// " + note;
            line.append(comment);
        }
        get("learning-code").append(line);
    }
}

// 測試結果：兩台機器人遇到同樣的 1000 個起始距離。
for (const [key, model] of Object.entries(models)) {
    const { test } = data[key];
    const item = get("results").insertRow();
    item.dataset.method = key;
    for (const text of [model, `每 ${data.widths[key] / 100} 公尺切一段`, `${usedRows(key).length} 列`, `${test.clears} 局`, `${test.hits} 局`, `${show(test.average)} 分`]) {
        item.insertCell().textContent = text;
    }
}
// 三種切法練習到每個檢查點時的平均成功率。
get("curve-head").innerHTML = "<tr><th>機器人把距離切多寬？</th>" + data.checkpoints.map(count => `<th>練習 ${count} 局</th>`).join("") + "</tr>";
for (const [key, rates] of Object.entries(data.curves)) {
    const item = get("curves").insertRow();
    item.dataset.method = key;
    const width = data.widths[key];
    item.insertCell().textContent = `${names[key]}每 ${width >= 50 ? width / 100 + " 公尺" : width + " 公分"}切一段，用到 ${usedRows(key).length} 列`;
    for (const rate of rates) item.insertCell().textContent = `跳過 ${rate}%`;
}

const saved = player.rememberProgress(() => ({ mode, method, when, steps }));
if (saved) {
    ({ mode, method, when } = saved);
    Object.assign(steps, saved.steps);
}
render();
