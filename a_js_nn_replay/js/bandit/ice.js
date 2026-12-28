import { createPlayback } from "./playback.js";
import { highlight } from "./highlight.js";

const get = (id) => document.getElementById(id);
const places = [["上1", "上2", "上3"], ["中1", "中2", "中3"], ["起點", "懸崖", "寶藏"]];
const directions = { up: "往上", down: "往下", left: "往左", right: "往右" };
const arrows = { up: "↑", down: "↓", left: "←", right: "→" };
const offsets = { up: [-1, 0], down: [1, 0], left: [0, -1], right: [0, 1] };
const models = { dry: "甲", icy: "乙" };
const STEP_SIZE = 0.1;
const data = await fetch("training/26_17_ice/replay.json").then(response => response.json());
// 重播檔每一步是一列數字，這裡照 fields 的順序換成有名字的欄位。
for (const key of Object.keys(models)) {
    for (const mode of ["learn", "demo"]) {
        data[key][mode] = data[key][mode].map(values => Object.fromEntries(data.fields.map((field, index) => [field, values[index]])));
    }
}
const episodes = data.icy.learn.at(-1).episode;
// 兩台機器人走的路不同，步數也不同，所以各自記住看到第幾步。
const steps = { dry: { learn: 0, demo: 0 }, icy: { learn: 0, demo: 0 } };
let mode = new URLSearchParams(location.search).get("mode") === "demo" ? "demo" : "learn";
let method = "icy";
let when = "after";
const player = createPlayback(get("playback"), (step, advance) => {
    if (advance) when = "after";
    steps[method][mode] = step;
    render();
}, data.icy.learn.length);

// 負數改用全形減號，和算式裡的減號一致。
const show = (value) => String(value).replace("-", "−");
// 「中2」這種格名後面接中文時補一個空格，寫成「中2 往右」，和筆記一致。
const spaced = (text) => text.replace(/([上中][1-3])(?=[\u4e00-\u9fff])/g, "$1 ");
const write = (id, text) => { get(id).textContent = spaced(text); };
const name = (row, column) => places[row][column];

// 回傳這一步是該局的第幾步。
function walked(frames, step) {
    const { episode } = frames[step - 1];
    let count = 0;
    for (let index = step - 1; index >= 0 && frames[index].episode === episode; index--) count++;
    return count;
}

// 從空白的表開始，把前 count 步的更新依序寫回去，得到那個時間點的表。
function tableAt(key, count) {
    const table = data[key].table.map(row => row.map(cell => Object.fromEntries(Object.keys(cell).map(direction => [direction, 0]))));
    for (const frame of data[key].learn.slice(0, count)) table[frame.row][frame.column][frame.direction] = frame.new;
    return table;
}

// 把一列估計寫成「往上 4.23 分、往右 2.81 分」。
function describe(row) {
    return Object.entries(row).map(([direction, value]) => `${directions[direction]} ${show(value)} 分`).join("、");
}

function best(row) {
    return Object.keys(row).reduce((top, direction) => row[direction] > row[top] ? direction : top);
}

// 跳轉按鈕依序帶讀者看這幾個關鍵時刻。
function moments(frames) {
    const find = (label, test) => ({ label, step: frames.findIndex(test) + 1 });
    return [
        find("看第一次掉下懸崖", frame => frame.reward < 0),
        find("看第一次滑倒", frame => frame.slipped),
        find("看第一次滑下懸崖", frame => frame.slipped && frame.reward < 0),
        find("看第一次拿到寶藏", frame => frame.reward > 0),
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

// 畫出同一格每次更新後的分數。橫軸是這一格第幾次更新，縱軸從 −10 到 10 分。
function drawHistory(frames, step, frame, cell) {
    const same = (item) => item.row === frame.row && item.column === frame.column && item.direction === frame.direction;
    const all = frames.filter(same);
    const seen = frames.slice(0, step).filter(same);
    const exact = data[method].exact[frame.row][frame.column][frame.direction];
    const x = (index) => 28 + 264 * index / Math.max(1, all.length);
    const y = (value) => 55 - 4.5 * value;
    const points = [[0, 0], ...seen.map((item, index) => [index + 1, item.new])].map(([index, value]) => `${x(index).toFixed(1)},${y(value).toFixed(1)}`).join(" ");
    write("history-title", `「${cell}」的分數怎麼變？`);
    get("chart").innerHTML = `
        <line class="zero" x1="28" x2="292" y1="${y(0)}" y2="${y(0)}"/>
        <line class="exact" x1="28" x2="292" y1="${y(exact)}" y2="${y(exact)}"/>
        <polyline class="line" points="${points}"/>
        <text x="2" y="${y(10) + 3}">10</text><text x="2" y="${y(0) + 3}">0</text><text x="2" y="${y(-10) + 3}">−10</text>`;
    write("history-note", `${models[method]}到這一步為止改了這一格 ${seen.length} 次，練習 ${episodes} 局一共改 ${all.length} 次。` +
        `虛線是長期平均 ${show(exact)} 分，${models[method]}不知道這個數字，只能一次一次靠近。`);
}

function render() {
    const learning = mode === "learn";
    const frames = data[method][mode];
    const step = steps[method][mode];
    const model = models[method];
    // 第 0 步只讀第一筆的初始值，尚未移動或領取獎勵。
    const frame = frames[Math.max(0, step - 1)];
    const { row, column, direction, reason, episode, reward, slipped, old, next_best: nextBest } = frame;
    const next = [frame.next_row, frame.next_column];
    const ended = nextBest === null;
    const wanted = [row + offsets[direction][0], column + offsets[direction][1]];
    const destination = name(...next);
    const cell = `${name(row, column)}${directions[direction]}`;
    const before = learning ? tableAt(method, Math.max(0, step - 1)) : data[method].table;
    const after = learning ? tableAt(method, step) : data[method].table;
    const values = step ? (when === "after" ? after : before) : before;
    const here = step ? next : [2, 0];
    const target = Math.round(1000 * (reward + (ended ? 0 : data.discount * nextBest))) / 1000;
    const score = frames.slice(0, step).filter(item => item.episode === episode).reduce((sum, item) => sum + item.reward, 0);
    player.render(step, frames.length);
    segment("mode", mode, value => { mode = value; when = "after"; });
    segment("method", method, value => { method = value; when = "after"; });
    segment("when", when, value => { when = value; });
    get("intro").textContent = learning
        ? `按「播放」連續看 ${episodes} 局，或按「下一步」慢慢看。右邊的按鈕可以直接跳到關鍵的那一步。`
        : "兩台機器人都已練習 500 局。這次兩台都站上會滑的冰面，只查表，不探索，也不改表。";
    get("step").innerHTML = `${learning ? "練習" : "測試"}第 <b>${episode}</b> / ${learning ? episodes : frames.at(-1).episode} 局　本局已走 <b>${step ? walked(frames, step) : 0}</b> 步`;
    get("score").textContent = show(step ? score : 0);
    get("progress").style.width = 100 * step / frames.length + "%";
    // 每格下面的小字是表上這一格目前最高分的方向。懸崖和寶藏是終點，寫的是走到會拿幾分。
    get("map").innerHTML = places.flatMap((names, rowIndex) => names.map((label, columnIndex) => {
        const end = rowIndex === 2 && columnIndex > 0;
        const occupied = here[0] === rowIndex && here[1] === columnIndex;
        const marks = [occupied ? "here" : "", end ? (columnIndex === 1 ? "cliff" : "goal") : "",
            step && slipped && wanted[0] === rowIndex && wanted[1] === columnIndex ? "wanted" : ""].join(" ");
        const icon = occupied ? "🤖" : end ? (columnIndex === 1 ? "🕳️" : "💰") : rowIndex === 2 ? "·" : "🧊";
        const estimates = values[rowIndex][columnIndex];
        const top = end ? "" : best(estimates);
        const hint = end ? (columnIndex === 1 ? "掉下去扣 10 分" : "走到拿 10 分")
            : Object.values(estimates).every(value => value === 0) ? "表上都記著 0 分"
            : `最高是<b>${directions[top]} ${show(estimates[top])} 分</b>`;
        return `<div class="${marks}"><span>${icon}</span>${label}<small>${hint}</small></div>`;
    })).join("");
    // 落點的名字已經寫出懸崖或寶藏，這裡只補這一步拿幾分。
    const result = reward < 0 ? "這一步扣 10 分" : `這一步得 ${reward} 分`;
    write("caption", !step ? `${model}站在起點。近路貼著懸崖走中排，遠路繞到上排。`
        : slipped ? `${model}想從${name(row, column)}${directions[direction]}走到${name(...wanted)}，但是滑倒了，往下滑到${destination}，${result}。`
        : `${model}從${name(row, column)}${directions[direction]}走到${destination}，${result}。`);
    get("title").textContent = `${model}的表記著什麼？`;
    get("when").hidden = !learning || !step;
    get("values").innerHTML = places.flatMap((names, rowIndex) => names.map((label, columnIndex) => rowIndex === 2 && columnIndex > 0 ? "" :
        `<tr><td>${label}</td>` + Object.keys(directions).map(key => {
            const estimates = values[rowIndex][columnIndex];
            if (!(key in estimates)) return `<td class="none">—</td>`;
            const changed = step && rowIndex === row && columnIndex === column && key === direction;
            const read = step && learning && !ended && rowIndex === next[0] && columnIndex === next[1] && estimates[key] === nextBest;
            return `<td class="${changed ? "focus" : read ? "read" : ""}">${show(estimates[key])}</td>`;
        }).join("") + "</tr>")).join("");
    write("guide", !step
        ? (learning ? "兩台機器人從空白的表開始，每格都記著 0 分。「—」代表那個方向是地圖外面，機器人不能走。" : `這張表保留第 ${episodes} 局結束時的估計。`)
        : !learning ? `淡色格是${model}這一步選的「${cell}」。測試時${model}只查表，不改表。`
        : `淡色格是${model}這一步改的「${cell}」，更新前記著 ${show(old)} 分，更新後記著 ${show(frame.new)} 分。` +
            (ended ? "" : `框起來的是${model}實際走到的${destination}最高的估計。`));
    write("action", !step ? `${model}站在起點，可以往上或往右。往右就是懸崖。`
        : reason === "explore" ? `${model}這次探索，不看表，隨機選到${directions[direction]}。`
        : reason === "tie" ? `${name(row, column)}這一列記著${describe(before[row][column])}，最高分不只一個，${model}隨機選到${directions[direction]}。`
        : `${name(row, column)}這一列記著${describe(before[row][column])}，${model}選分數最高的${directions[direction]}。`);
    get("formula").innerHTML = spaced(!step ? `起點這一列記著${describe(before[2][0])}`
        : !learning ? `${model}出發前估「${cell}」值 ${show(old)} 分，這一步實拿 ${show(reward)} 分`
        : (ended ? `目標 = 這一步實拿 = ${show(target)} 分` : `目標 = ${show(reward)} + ${data.discount} × ${show(nextBest)} = ${show(target)} 分`) +
            `<br>新估計 = ${show(old)} + ${STEP_SIZE} × (${show(target)} − ${old < 0 ? `(${show(old)})` : old}) = ${show(frame.new)} 分`);
    write("reason", !learning ? (slipped ? `${model}滑倒了。測試時${model}照表走，滑倒是冰面造成的。` : "測試時機器人不探索，每一步都選表上最高分的方向。")
        : !step ? "按右邊的按鈕可以直接跳到關鍵的那一步。"
        : (slipped ? `${model}選的是${directions[direction]}，所以改的是「${cell}」，不是往下。` : "") +
            (ended ? `${model}這一局結束，沒有下一格可查，目標就是這一步實拿的分數。` : `${destination}這一列記著${describe(before[next[0]][next[1]])}，最高是 ${show(nextBest)} 分。`) +
            `${model}的步長是 ${STEP_SIZE}，只把「${cell}」往目標修正一成，新估計四捨五入到小數第二位。`);
    get("history").hidden = !learning || !step;
    if (learning && step) drawHistory(frames, step, frame, cell);
    // 跳轉按鈕依序帶讀者看關鍵時刻，最後進入測試。
    const jump = get("continue");
    const upcoming = learning ? moments(data[method].learn).find(moment => moment.step > step) : null;
    if (upcoming) {
        jump.textContent = upcoming.label;
        jump.onclick = () => seek("learn", upcoming.step);
    } else if (learning) {
        jump.textContent = "看學完後在冰面上的測試";
        jump.onclick = () => seek("demo", 1);
    } else {
        jump.textContent = "回看練習的最後一步";
        jump.onclick = () => seek("learn", data[method].learn.length);
    }
    get("leap").hidden = !learning;
    get("episode").max = episodes;
    get("episode").onchange = (event) => {
        const wantedEpisode = Math.min(episodes, Math.max(1, Number(event.target.value) || 1));
        seek("learn", data[method].learn.findIndex(item => item.episode === wantedEpisode) + 1);
    };
    get("reset").onclick = () => seek(mode, 0);
    get("tests").hidden = learning;
    for (const item of get("results").rows) item.classList.toggle("focus", item.dataset.method === method);
    document.querySelector(".walkthrough").hidden = !learning || !step;
    if (learning && step) showCode(frame, model, cell, destination, target, before);
}

// 註解和呼叫參數直接讀取同一筆重播，避免切換模型後仍顯示另一個算例。
function showCode({ old, reward, next_row: nextRow, next_column: nextColumn, next_best: nextBest, new: result }, model, cell, destination, target, before) {
    const ended = nextBest === null;
    const lines = [
        ["", "training/26_17_ice/main.py 第 63–68 行的 update_value 計算新估計，第 82 行找出下一格最高的估計。"],
        ["double updateValue(double old, int reward,", `「${cell}」原本記著 ${show(old)} 分，這步實拿 ${show(reward)} 分。`],
        ["    Double nextBest, double discount, double stepSize) {", "程式用 null 表示這一局結束。"],
        ["    double target = reward;", `目標先取這步的 ${show(reward)} 分。`],
        ["    if (nextBest != null) {", ended ? `${model}這一局結束，跳過下一行。` : `${destination}最高記著 ${show(nextBest)} 分。`],
        ["        target += discount * nextBest;", ended ? "" : `目標變成 ${show(reward)} + ${data.discount} × ${show(nextBest)} = ${show(target)}。`],
        ["    }", ""],
        ["    return old + stepSize * (target - old);", `${model}只修正一成：${show(old)} + ${STEP_SIZE} × (${show(target)} − ${old < 0 ? `(${show(old)})` : old}) = ${show(result)}。`],
        ["}", ""],
        [ended ? "Double nextBest = null;" : `Double nextBest = max(table[${nextRow}][${nextColumn}]);`,
            ended ? `${model}走到${destination}，沒有下一格。` : `${destination}這一列記著${describe(before[nextRow][nextColumn])}。`],
        [`updateValue(${old}, ${reward}, nextBest, ${data.discount}, ${STEP_SIZE});`, "程式代入這一步的紀錄。"],
        ["", `→ 函式回傳 ${show(result)}，${model}把 ${show(result)} 寫回「${cell}」。`],
    ];
    get("learning-code").replaceChildren();
    for (const [source, note] of lines) {
        const line = document.createElement("span");
        line.className = "code-line" + (source.includes("return") ? " active" : "") + (source.startsWith("Double") ? " gap" : "");
        if (source) line.append(highlight(source));
        if (note) {
            const comment = document.createElement("span");
            comment.className = "comment";
            comment.textContent = "// " + spaced(note);
            line.append(comment);
        }
        get("learning-code").append(line);
    }
}

// 測試結果：兩張表都在會滑的冰面上各走 1000 局。
for (const [key, model] of Object.entries(models)) {
    const { test, table } = data[key];
    const item = get("results").insertRow();
    item.dataset.method = key;
    for (const text of [model, `${model}選${directions[best(table[1][0])]}`, `${test.falls} 局`, `${test.treasures} 局`, `${show(test.average)} 分`]) {
        item.insertCell().textContent = text;
    }
}
get("primer").onclick = event => {
    event.preventDefault();
    player.pause();
    get("reading").querySelector("iframe").src = event.currentTarget.href;
    get("reading").showModal();
};
render();
