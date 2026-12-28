import { createPlayback } from "./playback.js";
import { highlight } from "./highlight.js";

const get = (id) => document.getElementById(id);
const places = ["起點", "第二格", "第三格"];
const directions = { up: "往上", left: "往左", right: "往右" };
const arrows = { up: "↑", left: "←", right: "→" };
const models = { immediate: "甲", future: "乙" };
const data = await fetch("training/26_16c_fork/replay.json").then(response => response.json());
const episodes = data.future.learn.at(-1).episode;
// 兩台機器人走的路不同，步數也不同，所以各自記住看到第幾步。
const steps = { immediate: { learn: 0, demo: 0 }, future: { learn: 0, demo: 0 } };
let mode = new URLSearchParams(location.search).get("mode") === "demo" ? "demo" : "learn";
let method = "future";
let when = "after";
const player = createPlayback(get("playback"), (step, advance) => {
    if (advance) when = "after";
    steps[method][mode] = step;
    render();
}, data.future.learn.length);

// 回傳這一步是該局的第幾步。
function walked(frames, step) {
    const { episode } = frames[step - 1];
    return frames.slice(0, step).filter(frame => frame.episode === episode).length;
}

// 把一列估計寫成「往上 4 分、往右 0 分」。
function describe(row) {
    return Object.entries(row).map(([direction, value]) => `${directions[direction]} ${value} 分`).join("、");
}

// 表格有改變的步驟才值得跳過去看。
function moments(frames) {
    return frames.flatMap((frame, index) =>
        JSON.stringify(frame.before) === JSON.stringify(frame.after) ? [] : [index + 1]);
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

function render() {
    const learning = mode === "learn";
    const frames = data[method][mode];
    const step = steps[method][mode];
    const model = models[method];
    // 第 0 步只讀第一筆的初始值，尚未移動或領取獎勵。
    const frame = frames[Math.max(0, step - 1)];
    const { position, direction, reason, episode, reward, before, after, following, next_best: nextBest } = frame;
    const ended = following === null;
    const destination = ended ? (direction === "up" ? "小寶藏" : "大寶藏") : places[following];
    const spot = !step ? 0 : ended ? direction : following;
    const values = step ? frame[when] : before;
    const cell = `${places[position]}${directions[direction]}`;
    player.render(step, frames.length);
    segment("mode", mode, value => { mode = value; when = "after"; });
    segment("method", method, value => { method = value; when = "after"; });
    segment("when", when, value => { when = value; });
    get("intro").textContent = learning
        ? "按「播放」連續看 20 局，或按「下一步」慢慢看。甲和乙走的路不同，切換時各自停在自己看到的那一步。"
        : "兩台機器人都已練習 20 局。這次只查表，不探索，也不改表。請比較兩台機器人從起點選哪條路。";
    get("step").innerHTML = `第 <b>${episode}</b> / ${learning ? episodes : 1} 局　本局已走 <b>${step ? walked(frames, step) : 0}</b> 步`;
    get("score").textContent = step ? frame.score : 0;
    get("progress").style.width = 100 * step / frames.length + "%";
    // 每格下面的小字寫著機器人怎麼走到這格、這一步拿幾分。
    const tiles = [["up", "小寶藏", "💰", "往上走到這裡拿 4 分"], ["", "", "", ""], ["", "", "", ""], ["", "", "", ""],
        [0, "起點", "·", "每局從這裡出發"], [1, "第二格", "·", "往右走到這裡拿 1 分"],
        [2, "第三格", "·", "往右走到這裡拿 2 分"], ["right", "大寶藏", "💰", "往右走到這裡拿 10 分"]];
    get("map").innerHTML = tiles.map(([key, name, icon, gain]) =>
        `<div class="${name ? key === spot ? "here" : "" : "blank"}"><span>${key === spot ? "🤖" : icon}</span>${name}<small>${gain}</small></div>`
    ).join("");
    get("caption").textContent = !step ? `${model}站在起點。往上走一步拿 4 分，往右走三步依序拿 1 分、2 分、10 分。`
        : `${model}從${places[position]}${directions[direction]}走${ended ? "，拿到" : "到"}${destination}，這一步實拿 ${reward} 分。` +
            (ended && step < frames.length ? "下一局會從起點出發。" : "");
    get("title").textContent = `${model}的表記著什麼？`;
    get("when").hidden = !learning || !step;
    get("values").innerHTML = values.map((row, index) => `<tr><td>${places[index]}</td>` +
        Object.keys(directions).map(key => {
            if (!(key in row)) return `<td class="none">—</td>`;
            const changed = step && index === position && key === direction;
            const read = step && learning && index === following && row[key] === nextBest;
            return `<td class="${changed ? "focus" : read ? "read" : ""}">${row[key]}</td>`;
        }).join("") + "</tr>"
    ).join("");
    get("guide").textContent = !step
        ? (learning ? "兩台機器人從空白的表開始，每格都記著 0 分。「—」代表機器人在那一格不能往那個方向走。" : `這張表保留第 ${episodes} 局結束時的估計。`)
        : !learning ? `淡色格是${model}這一步選的「${cell}」。展示時${model}只查表，不改表。`
        : `淡色格是${model}這一步改的「${cell}」，更新前記著 ${before[position][direction]} 分，更新後記著 ${after[position][direction]} 分。` +
            (ended ? "" : `框起來的是下一格（${destination}）最高的估計。`);
    get("action").textContent = !step ? `${model}站在起點，要往上還是往右？`
        : reason === "explore" ? `${model}這次探索，不看表，隨機選到${directions[direction]}。`
        : reason === "tie" ? `${places[position]}這一列記著${describe(before[position])}，分數一樣高，${model}隨機選到${directions[direction]}。`
        : `${places[position]}這一列記著${describe(before[position])}，${model}選分數最高的${directions[direction]}。`;
    get("formula").textContent = !step ? `起點這一列記著${describe(before[0])}`
        : !learning ? `${model}出發前估這一步值 ${before[position][direction]} 分，這一步實拿 ${reward} 分`
        : ended ? `新估計 = 這一步實拿 = ${reward} 分`
        : `新估計 = ${reward} + ${data[method].discount} × ${nextBest} = ${after[position][direction]} 分`;
    get("reason").textContent = !learning ? "甲只估這一步會拿幾分，乙還把後面的分數折算進來。"
        : !step ? "按右邊的按鈕可以直接跳到表格改變的那一步。"
        : ended ? `${model}拿到寶藏，這一局結束，沒有下一格可查。${model}把實拿的 ${reward} 分寫進「${cell}」。`
        : `下一格（${destination}）這一列記著${describe(before[following])}，最高是 ${nextBest} 分。` +
            (method === "immediate" ? `甲把這個分數乘以 0，只把這一步實拿的 ${reward} 分寫進「${cell}」。`
                : (nextBest === 0 ? "乙把 0 分打九折，還是 0 分。" : `乙把 ${nextBest} 分打九折。`) +
                    `乙再加上這一步實拿的 ${reward} 分，寫進「${cell}」。`);
    // 跳轉按鈕依序帶讀者看表格改變的每一步，最後進入展示。
    const jump = get("continue");
    const changes = moments(data[method].learn);
    const target = learning ? changes.find(change => change > step) : changes.at(-1);
    if (target) {
        const label = `第 ${data[method].learn[target - 1].episode} 局第 ${walked(data[method].learn, target)} 步`;
        jump.textContent = learning ? `看${label}` : `回看${label}`;
        jump.onclick = () => seek("learn", target);
    } else {
        jump.textContent = "看學完後的第一步";
        jump.onclick = () => seek("demo", 1);
    }
    get("reset").onclick = () => seek(mode, 0);
    for (const row of get("results").rows) {
        row.classList.toggle("focus", learning && step > 0 && Number(row.dataset.episode) === episode);
    }
    document.querySelector(".walkthrough").hidden = !learning || !step;
    if (learning && step) showCode(frame, model, cell, destination);
}

// 註解和呼叫參數直接讀取同一筆重播，避免切換模型後仍顯示另一個算例。
function showCode({ before, after, position, direction, reward, following, next_best: nextBest }, model, cell, destination) {
    const discount = data[method].discount;
    const old = before[position][direction];
    const result = after[position][direction];
    const ended = following === null;
    const lines = [
        ["", "training/26_16c_fork/main.py 第 40–45 行的 update_value 計算新估計，第 58 行找出下一格最高的估計。"],
        ["double updateValue(double old, int reward,", `「${cell}」原本記著 ${old} 分，這步實拿 ${reward} 分。`],
        ["    Double nextBest, double discount, double stepSize) {", "程式用 null 表示拿到寶藏。"],
        ["    double target = reward;", `目標先取這步的 ${reward} 分。`],
        ["    if (nextBest != null) {", ended ? `${model}拿到寶藏，跳過下一行。` : `下一格最高記著 ${nextBest} 分。`],
        ["        target += discount * nextBest;", ended ? "" : `${model}算出 ${reward} + ${discount} × ${nextBest} = ${result}。`],
        ["    }", ""],
        ["    return old + stepSize * (target - old);", `${model}算出 ${old} + 1 × (${result} − ${old}) = ${result}。`],
        ["}", ""],
        [ended ? "Double nextBest = null;" : `Double nextBest = max(table[${following}]);`,
            ended ? `${model}拿到寶藏，沒有下一格。` : `${destination}這一列記著${describe(before[following])}，最高是 ${nextBest} 分。`],
        [`updateValue(${old}, ${reward}, nextBest, ${discount}, 1);`, "程式代入這一步的紀錄。"],
        ["", `→ 函式回傳 ${result}，${model}把 ${result} 寫回「${cell}」。`],
    ];
    get("learning-code").replaceChildren();
    for (const [source, note] of lines) {
        const row = document.createElement("span");
        row.className = "code-line" + (source.includes("return") ? " active" : "") + (source.startsWith("Double") ? " gap" : "");
        if (source) row.append(highlight(source));
        if (note) {
            const comment = document.createElement("span");
            comment.className = "comment";
            comment.textContent = "// " + note;
            row.append(comment);
        }
        get("learning-code").append(row);
    }
}

// 每局一列，列出兩台機器人走的方向和整局得分。
for (let episode = 1; episode <= episodes; episode++) {
    const row = get("results").insertRow();
    row.dataset.episode = episode;
    const button = document.createElement("button");
    button.textContent = `第 ${episode} 局`;
    // 跳到目前這台機器人該局的最後一步。
    button.onclick = () => seek("learn", data[method].learn.findLastIndex(frame => frame.episode === episode) + 1);
    row.insertCell().append(button);
    for (const model of [data.immediate, data.future]) {
        const frames = model.learn.filter(frame => frame.episode === episode);
        const path = row.insertCell();
        path.className = "path";
        path.textContent = frames.map(frame => arrows[frame.direction]).join("");
        row.insertCell().textContent = frames.at(-1).score;
    }
}
for (const [key, model] of Object.entries(data)) {
    const total = model.learn.filter(frame => frame.following === null).reduce((sum, frame) => sum + frame.score, 0);
    get(`total-${key}`).textContent = total;
}
get("primer").onclick = event => {
    event.preventDefault();
    player.pause();
    get("reading").querySelector("iframe").src = event.currentTarget.href;
    get("reading").showModal();
};
render();
