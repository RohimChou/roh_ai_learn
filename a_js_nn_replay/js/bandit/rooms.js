import { createPlayback } from "./playback.js";
import { createMachines, percent } from "./machines.js";
import { estimates, leaders, MACHINES } from "./model.js";
import { experiment, RATES, ROOMS } from "./rooms-model.js";
import { highlight } from "./highlight.js";

const get = (id) => document.getElementById(id);
const models = ["shared", "separate"];
const names = { shared: "甲・共用", separate: "乙・分房" };
const modes = {
    learn: "甲把兩間的紀錄混在一起，乙分開記。兩個 AI 每次都進同一間房，在同一步選同一台就會得到相同結果。切換甲、乙可以看各自的選擇。",
    demo: "兩個 AI 都已經訓練 100 次。現在重抽房間和獎勵，AI 只查訓練好的表，每次都選該列估計最高的機台，並列時選代號最前面的一台。",
};
const requested = new URLSearchParams(location.search).get("mode");
let mode = requested === "demo" ? "demo" : "learn";
let seed = 16;
let game = experiment(seed);
let model = "separate";
let when = "after";
let phase = mode === "demo" ? "demo" : "learn";
const steps = { learn: 0, demo: 0 };
const player = createPlayback(get("playback"), (step, animate) => {
    // 拖曳時保留前後對照，繼續播放時顯示每次拉完的分數。
    if (mode === "learn" && (animate || !step)) when = "after";
    steps[mode] = step;
    render(animate);
});
const drawMachines = createMachines(get("machines"));

function select(group, key, value) {
    for (const button of get(group).children) {
        button.setAttribute("aria-pressed", button.dataset[key] === value);
    }
}

function modelChoice(frame, before) {
    if (frame.reason === "first") return "這一列還沒試完，先按 A、B、C 的順序試台";
    if (frame.reason === "explore") return "這次探索，從三台中隨機抽一台";
    const row = before.rows[frame.index];
    const best = leaders(row);
    const top = percent(estimates(row)[frame.arm]);
    if (best.length === 1) return `${MACHINES[frame.arm]} 台的估計值最高（${top}）`;
    const rule = frame.reason === "fixed" ? "選代號最前面的" : "用抽籤決定";
    return `${best.map((arm) => MACHINES[arm]).join("、")} 台並列最高（${top}），${rule}`;
}

function updateText(before, frame) {
    const { index, arm } = frame;
    const old = estimates(before.rows[index])[arm];
    const row = frame.rows[index];
    const value = percent(estimates(row)[arm]);
    const from = old === null ? "第一次有紀錄" : `原本估計為 ${percent(old)}`;
    return `${MACHINES[arm]} 台${from}，這次拉完後用 ${row.wins[arm]} ÷ ${row.counts[arm]} 算出 ${value}。`;
}

// 選台前和拉完後共用同一個步數，切換時只改讀取的快照。
function memoryTable(key, frames, step, room) {
    const frame = frames[step];
    const before = frames[Math.max(0, step - 1)];
    const preview = mode === "learn" && when === "before";
    const display = preview ? before : frame;
    const shared = key === "shared";
    const block = document.createElement("section");
    block.className = "memory";
    block.innerHTML = `<div class="row"><strong>${names[key]} · ${shared ? "Q(a)" : "Q(s, a)"}</strong>
        <strong>${display.score} 分</strong></div>
        <table aria-label="${names[key]}的行動價值"><thead><tr><th>紀錄</th><th>A 台</th><th>B 台</th><th>C 台</th></tr></thead>
        <tbody></tbody></table><p></p>`;
    display.rows.forEach((row, index) => {
        const line = block.querySelector("tbody").insertRow();
        if (!shared) line.dataset.room = index;
        line.classList.toggle("read", shared || index === room);
        line.innerHTML = `<th scope="row">${shared ? "共用" : ROOMS[index]}</th>`;
        estimates(row).forEach((value, arm) => {
            const cell = line.insertCell();
            cell.classList.toggle("chosen", index === frame.index && arm === frame.arm);
            cell.innerHTML = `${percent(value)}<small>${row.wins[arm]} / ${row.counts[arm]}</small>`;
        });
    });
    const text = block.querySelector("p");
    if (mode === "demo") {
        const picks = display.rows.map((row) => MACHINES[leaders(row)[0]] + " 台");
        text.textContent = shared ? `甲進哪間都選 ${picks[0]}。` : `乙進紅房選 ${picks[0]}，進藍房選 ${picks[1]}。`;
    } else if (step === 0) {
        text.textContent = shared ? "甲只記機台，兩間都查這三格。" : "同一台在紅房和藍房各有一格。";
    } else if (preview) {
        text.textContent = `${names[key][0]}準備選 ${MACHINES[frame.arm]} 台。${modelChoice(frame, before)}。`;
    } else {
        const owner = names[key][0];
        text.textContent = `${owner}選 ${MACHINES[frame.arm]} 台，${frame.reward ? "中獎" : "沒中"}。` + updateText(before, frame);
    }
    return block;
}

function render(animate = false) {
    const demo = mode === "demo";
    const step = steps[mode];
    const phaseData = demo ? game.demo : game.learn;
    const frames = phaseData[model];
    const frame = frames[step];
    const before = frames[Math.max(0, step - 1)];
    const turnIndex = Math.max(0, step - 1);
    const room = phaseData.turns[turnIndex].room;
    const rowIndex = model === "shared" ? 0 : room;
    const pre = mode === "learn" && when === "before" && step > 0;
    const completed = pre ? step - 1 : step;
    const row = (pre ? before : frame).rows[rowIndex];
    const showLast = step > 0 && !pre;

    select("modes", "mode", mode);
    select("models", "model", model);
    select("when", "when", when);
    get("intro").textContent = modes[mode];
    get("seed").textContent = `第 ${seed} 場`;
    get("step").textContent = completed;
    get("score").textContent = pre ? before.score : frame.score;
    get("owner").textContent = names[model][0];
    get("progress").style.width = completed + "%";
    get("room-strip").dataset.room = room;
    get("room").textContent = `第 ${turnIndex + 1} 次 · ${ROOMS[room]}`;
    get("when").hidden = mode !== "learn";
    get("when").querySelector('[data-when="before"]').disabled = step === 0;
    player.render(step);
    drawMachines({
        frame: { ...row, arm: showLast ? frame.arm : undefined, reward: frame.reward },
        step, reveal: get("reveal").checked, rates: RATES[room], animate,
    });
    const source = model === "separate" ? ROOMS[room] : "兩間共用";
    const timing = demo ? "訓練結束時" : pre ? "選台前" : !step ? "目前" : "拉完後";
    get("caption").textContent = `機台下方顯示${timing}${source}的紀錄。長條越長，這台的實測中獎率越高。`;
    const action = get("action");
    const reason = get("reason");
    if (step === 0) {
        action.textContent = `第 1 次，兩個 AI 都進了${ROOMS[room]}。`;
        reason.textContent = demo ? "按「下一步」看模型怎麼依照訓練好的表選台。"
            : "每列先各試三台一次。之後模型有 20% 的機率隨機探索，另外 80% 的機率選該列估計最高的機台。";
    } else if (pre) {
        action.textContent = `第 ${step} 次，${names[model][0]}在${ROOMS[room]}準備選 ${MACHINES[frame.arm]} 台。`;
        reason.textContent = `${modelChoice(frame, before)}。按「拉完後」看這次得幾分，哪一格跟著變。`;
    } else {
        action.textContent = `第 ${step} 次，${names[model][0]}在${ROOMS[room]}選 ${MACHINES[frame.arm]} 台，${frame.reward ? "中獎得 1 分" : "沒中得 0 分"}。`;
        reason.textContent = `${names[model][0]}查${source}那一列。${modelChoice(frame, before)}。`
            + (demo ? "展示期間只計分，不改表格。" : "只有框起來的那格會更新。");
    }
    get("memory-title").textContent = demo ? "訓練結束時的記憶" : "讀哪列、改哪格？";
    get("guide").textContent = "小字顯示中獎次數 / 拉動次數。「—」代表還沒試過。"
        + (demo ? "底色標出這次讀的列，外框標出選中的機台。"
            : "底色標出讀取的列，外框標出這次要更新的格子。切換前後，看看哪個數字變了。");
    get("tables").replaceChildren(...models.map((key) => memoryTable(key, phaseData[key], step, room)));
    get("continue").textContent = demo ? "回到 AI 學習 ›" : "看訓練後的表現 ›";
}

function averages() {
    const totals = { learn: [0, 0], demo: [0, 0] };
    for (let i = 1; i <= 100; i++) {
        const run = experiment(i);
        for (const key of ["learn", "demo"]) {
            totals[key][0] += run[key].shared.at(-1).score;
            totals[key][1] += run[key].separate.at(-1).score;
        }
    }
    return totals;
}

const totals = averages();
function compare() {
    select("phase", "phase", phase);
    get("current").textContent = `第 ${seed} 場`;
    get("conditions").textContent = (phase === "learn" ? "訓練時，兩個 AI 都會探索並更新估計。" : "學完後，兩個 AI 在新的一局只查表選台。")
        + "表格顯示每場拉滿 100 次的總分。淡色欄把第 1～100 場的總分取平均。";
    get("results").replaceChildren();
    models.forEach((key, i) => {
        const row = get("results").insertRow();
        row.innerHTML = `<th scope="row">${names[key]}</th><td>${game[phase][key].at(-1).score} 分</td>
            <td>${(totals[phase][i] / 100).toFixed(2)} 分</td><td>${i ? 80 : 50} 分</td>`;
    });
    const difference = game[phase].separate.at(-1).score - game[phase].shared.at(-1).score;
    const gap = (totals[phase][1] - totals[phase][0]) / 100;
    get("summary").textContent = `第 ${seed} 場${difference ? "乙比甲" + (difference > 0 ? "多" : "少") + "拿 " + Math.abs(difference) + " 分" : "甲乙同分"}。前 100 場中，乙平均比甲多拿 ${gap.toFixed(2)} 分。`;
}

function changeMode(next) {
    player.pause();
    mode = next;
    phase = mode === "demo" ? "demo" : "learn";
    const url = new URL(location.href);
    url.searchParams.set("mode", next);
    url.searchParams.delete("example");
    history.replaceState(null, "", url);
    compare();
    render();
}

function startGame(number) {
    seed = number;
    game = experiment(seed);
    steps.learn = steps.demo = 0;
    when = "after";
    changeMode(mode);
}

get("new").onclick = () => startGame(seed === 1000000 ? 1 : seed + 1);
get("example").onclick = () => {
    if (seed !== 16) {
        // 另看固定範例時保留使用者正在玩的場次。
        window.open("bandit-rooms.html?mode=learn&example=15", "_blank", "noopener");
        player.pause();
        return;
    }
    model = "separate";
    when = "before";
    steps.learn = 15;
    changeMode("learn");
};
get("reset").onclick = () => {
    player.pause();
    steps[mode] = 0;
    if (mode === "learn") when = "after";
    render();
};
get("modes").onclick = ({ target }) => {
    if (target.dataset.mode) changeMode(target.dataset.mode);
};
get("models").onclick = ({ target }) => {
    if (!target.dataset.model) return;
    model = target.dataset.model;
    render();
};
get("when").onclick = ({ target }) => {
    if (!target.dataset.when) return;
    player.pause();
    when = target.dataset.when;
    render();
};
get("phase").onclick = ({ target }) => {
    if (!target.dataset.phase) return;
    phase = target.dataset.phase;
    compare();
};
get("reveal").onchange = () => render();
get("continue").onclick = () => changeMode(mode === "learn" ? "demo" : "learn");
for (const id of ["primer", "proof"]) {
    get(id).onclick = (event) => {
        if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
        event.preventDefault();
        player.pause();
        get("reading").querySelector("iframe").src = event.currentTarget.href;
        get("reading").showModal();
    };
}

if (mode === "learn" && new URLSearchParams(location.search).get("example") === "15") {
    get("example").click();
} else {
    compare();
    render();
}

// 例子固定用第 16 場第 15 次，讓讀者可以逐格對照前導筆記。
function showCode() {
    const lines = [
        ["", "training/26_16a_rooms/main.py:23–40 train() 更新次數。js/bandit/model.js:42–45 estimates() 計算 Q。"],
        ["double updateValue(int[][] counts, int[][] wins,", "兩張表都把紅房放在第 0 列、藍房放在第 1 列。"],
        ["                   int room, int arm, int reward) {", "乙在紅房選 A 台並中獎，所以輸入依序是 0、0、1。"],
        ["    counts[room][arm] += 1;", "紅房 A 台的拉動次數從 4 增加到 5。"],
        ["    wins[room][arm] += reward;", "紅房 A 台的中獎次數從 3 增加到 4。"],
        ["    double value = (double) wins[room][arm]", "程式把中獎次數轉成 4.0，讓除法保留小數。"],
        ["                 / counts[room][arm];", "程式用 4.0 除以 5，得到 0.8。"],
        ["    return value;", "函式回傳紅房 A 台的新估計值 0.8。"],
        ["}", ""],
        ["int[][] counts = {{4, 3, 2}, {1, 3, 1}};", "兩間各自記錄 A、B、C 拉過幾次。"],
        ["int[][] wins = {{3, 2, 0}, {0, 2, 0}};", "兩間各自記錄 A、B、C 中過幾次。"],
        ["updateValue(counts, wins, 0, 0, 1);", "程式記下第 15 次的結果。"],
        ["", "→ 函式回傳 0.8，紅房 A 台的估計值從 75% 升到 80%。"],
    ];
    for (const [source, note] of lines) {
        const row = document.createElement("span");
        row.className = source.includes("+=") ? "code-line active" : "code-line";
        if (source) row.append(highlight(source));
        if (note) {
            const comment = document.createElement("span");
            comment.className = "comment";
            comment.textContent = "// " + note;
            row.append(comment);
        }
        get("learning-code").append(row, "\n");
    }
}
showCode();
