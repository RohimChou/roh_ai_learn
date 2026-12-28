import { createPlayback } from "./playback.js";
import { highlight } from "./highlight.js";

const get = (id) => document.getElementById(id);
const names = ["起點", "第二格", "第三格", "寶藏"];
const data = await fetch("training/26_16b_treasure/replay.json").then(response => response.json());
const length = data.future.demo.length;
const steps = { learn: 0, demo: 0 };
let mode = new URLSearchParams(location.search).get("mode") === "demo" ? "demo" : "learn";
let method = "future";
let when = "after";
const player = createPlayback(get("playback"), (step, advance) => {
    if (advance) when = "after";
    steps[mode] = step;
    render();
}, data.future.learn.length);

function seek(nextMode, step) {
    player.pause();
    mode = nextMode;
    steps[mode] = step;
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
    const step = steps[mode];
    const model = method === "future" ? "乙" : "甲";
    // 第 0 步只讀第一筆的初始值，尚未移動或領取獎勵。
    const frame = frames[Math.max(0, step - 1)];
    const { position, episode, reward, before, after, following } = frame;
    const current = step ? position + 1 : 0;
    const values = step ? frame[when] : before;
    player.render(step, frames.length);
    segment("mode", mode, value => { mode = value; when = "after"; });
    segment("method", method, value => { method = value; });
    segment("when", when, value => { when = value; });
    get("intro").textContent = learning
        ? "兩個模型都只能往右走。每局走三步，回到起點時保留估計。按「下一步」看模型每次改哪一格。"
        : "兩個模型都已走完三局。這次只查表，整局都不更新。請比較第一步的估計與實得分數。";
    get("step").innerHTML = `第 <b>${episode}</b> / ${frames.length / length} 局　已走 <b>${current}</b> / 3 步`;
    get("score").textContent = current === length ? reward : 0;
    get("progress").style.width = 100 * step / frames.length + "%";
    get("path").innerHTML = names.map((name, index) =>
        `<div class="${index === current ? "here" : ""}"><span>${index === current ? "🤖" : index === length ? "💰" : "·"}</span>${name}</div>`
    ).join("");
    get("caption").textContent = step
        ? `${model}從${names[position]}走到${names[current]}，這一步實得 ${reward} 分。` +
            (current === length && step < frames.length ? "下一局會從起點出發。" : "")
        : `${model}站在起點。前兩步各得 0 分，走到寶藏才得 10 分。`;
    get("title").textContent = `${model}記住了什麼？`;
    get("when").hidden = !learning || !step;
    get("values").innerHTML = values.map((value, index) =>
        `<tr class="${step && index === position ? "focus" : ""}"><td>${names[index]}</td><td>${value}</td></tr>`
    ).join("");
    get("guide").textContent = !step ? (learning ? "兩個模型從空白紀錄開始，每格都估 0 分。" : "這張表保留第三局結束時的估計。")
        : learning ? `淡色列標出剛離開的${names[position]}。更新前估 ${before[position]} 分，更新後估 ${after[position]} 分。其餘兩列維持原值。`
        : `淡色列標出${model}出發前讀取的${names[position]}。模型保留原本的估計。`;
    get("action").textContent = !step ? `${model}從起點往右走，估計值是多少？`
        : following === null ? "模型已抵達終點，沒有下一步。" : `${model}查到下一格（${names[current]}）原本的估計為 ${following} 分。`;
    get("formula").textContent = !step ? `起點目前估 ${before[0]} 分`
        : !learning ? `出發前估 ${before[position]} 分，這一步拿到 ${reward} 分`
        : method === "future" && following !== null ? `新估計 = ${reward} + 0.9 × ${following} = ${after[position]} 分`
        : `新估計 = 本步獎勵 = ${reward} 分`;
    get("reason").textContent = !learning ? "甲只估這一步會拿幾分，乙還把未來的分數折算進來。"
        : !step ? "試著走到第二局第二步，再切換甲、乙比較同一步。"
        : following === null ? "兩個模型都只記下這一步拿到的 10 分。先前走過的格子要等下次離開時才更新。"
        : method === "immediate" ? "甲只看這一步實得的分數，忽略下一格的估計。"
        : following === 0 ? "乙現在讀到的下一格仍是 0 分。等下一局走到這裡，乙才會再讀一次。"
        : `乙把下一格的 ${following} 分打九折，算進${names[position]}的估計。`;
    const jump = get("continue");
    if (!learning) {
        jump.textContent = "回看第三局第一步";
        jump.onclick = () => seek("learn", 7);
    } else if (step < 5) {
        jump.textContent = "看第二局第二步";
        jump.onclick = () => seek("learn", 5);
    } else if (step < 7) {
        jump.textContent = "看第三局第一步";
        jump.onclick = () => seek("learn", 7);
    } else {
        jump.textContent = "看學完後的第一步";
        jump.onclick = () => seek("demo", 1);
    }
    get("reset").onclick = () => seek(mode, 0);
    for (const row of get("results").rows) {
        row.classList.toggle("focus", learning && Number(row.dataset.step) === step);
    }
    document.querySelector(".walkthrough").hidden = !learning || !step;
    if (learning && step) showCode(frame);
}

// 註解和呼叫參數直接讀取同一筆重播，避免切換模型後仍顯示另一個算例。
function showCode({ before, after, position, reward, following }) {
    const discount = data[method].discount;
    const old = before[position];
    const result = after[position];
    const lines = [
        ["", "training/26_16b_treasure/main.py 第 11–15 行的 update_value 計算新估計。"],
        ["double updateValue(double old, int reward,", `模型原本估 ${old} 分，這步拿到 ${reward} 分。`],
        ["    Double following, double discount, double stepSize) {", "程式用 null 表示已抵達終點。"],
        ["    double target = reward;", `目標先取這步的 ${reward} 分。`],
        ["    if (following != null) {", following === null ? "模型抵達終點，跳過下一行。" : `下一格原本估 ${following} 分。`],
        ["        target += discount * following;", following === null ? "" : `模型算出 ${reward} + ${discount} × ${following} = ${result}。`],
        ["    }", ""],
        ["    return old + stepSize * (target - old);", `模型算出 ${old} + 1 × (${result} − ${old}) = ${result}。`],
        ["}", ""],
        [`updateValue(${old}, ${reward}, ${following}, ${discount}, 1);`, "程式代入這一步的紀錄。"],
        ["", `→ 函式回傳 ${result}，模型把 ${result} 寫回${names[position]}。`],
    ];
    get("learning-code").replaceChildren();
    for (const [source, note] of lines) {
        const row = document.createElement("span");
        row.className = source.includes("return") ? "code-line active" : "code-line";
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

for (let step = length; step <= data.future.learn.length; step += length) {
    const row = get("results").insertRow();
    row.dataset.step = step;
    const button = document.createElement("button");
    button.textContent = `第 ${step / length} 局`;
    button.onclick = () => seek("learn", step);
    row.insertCell().append(button);
    for (const model of [data.immediate, data.future]) {
        for (const value of model.learn[step - 1].after) row.insertCell().textContent = value;
    }
}
get("primer").onclick = event => {
    event.preventDefault();
    player.pause();
    get("reading").querySelector("iframe").src = event.currentTarget.href;
    get("reading").showModal();
};
render();
