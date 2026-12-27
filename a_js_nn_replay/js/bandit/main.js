import { createPlayer } from "../player.js";
import { createChart } from "./chart.js";
import { createMachines, percent } from "./machines.js";
import { demonstration, environment, estimates, initialFrame, leaders, MACHINES, PULLS, pull, run, STRATEGIES } from "./model.js";

const find = (id) => document.getElementById(id);
const modes = {
    manual: ["你會選哪一台？", "你有 100 次機會。每次點一台，中獎就得 1 分。你能找出最常中獎的機台嗎？"],
    learn: ["AI 為什麼選這台？", "按「下一步」看人工智慧（Artificial Intelligence，AI）怎麼選台，或按「播放」看完 100 次。"],
    demo: ["訓練後選了哪一台？", "AI 先學習 100 次，再固定選實測中獎率最高的一台。這一局重新抽獎，AI 不再改變選擇。"],
};
const policyHelp = {
    epsilon: "AI 先各試一次，再用 ε 的機率隨機選台，其餘時間選實測中獎率最高的機台。",
    greedy: "AI 先各試一次，之後只挑實測中獎率最高的機台。同分就抽籤。",
    random: "AI 每次都隨機選台。三台機會相同，過去的紀錄不影響選擇。",
};
const requested = new URLSearchParams(location.search).get("mode");
let mode = Object.hasOwn(modes, requested) ? requested : "manual";
let seed = 15;
let swap = false;
let epsilon = 0.2;
let strategy = "epsilon";
let scope = "now";
let rounds, training, demo, manual;
let playing = false;
const steps = { manual: 0, learn: 0, demo: 0 };
const drawChart = createChart(document.querySelector(".comparison"));
const drawMachines = createMachines(find("machines"), playManually);
const player = createPlayer({
    onTick: advance,
    onPlayingChange(value) {
        playing = value;
        find("play").textContent = playing ? "暫停" : steps[mode] === PULLS ? "重播" : "播放";
    },
});
player.setSpeed(Number(find("speed").value));

function refreshTraining() {
    player.pause();
    training = Object.fromEntries(Object.keys(STRATEGIES).map((key) => [key, run(rounds, key, epsilon)]));
    demo = demonstration(seed, rounds, training[strategy]);
    render();
}

function startGame() {
    rounds = environment(seed, swap);
    manual = [initialFrame()];
    steps.manual = steps.learn = steps.demo = 0;
    scope = "now";
    find("reveal").checked = false;
    refreshTraining();
}

function playManually(arm) {
    if (mode !== "manual" || steps.manual === PULLS) return;
    const turn = rounds[steps.manual];
    manual.push(pull(manual.at(-1), arm, "manual", turn.rewards[arm]));
    steps.manual++;
    render(true);
}

function advance() {
    if (mode === "manual" || steps[mode] >= PULLS) return;
    steps[mode]++;
    if (steps[mode] === PULLS) player.pause();
    render(true);
}

function changeMode(next) {
    player.pause();
    mode = next;
    const url = new URL(location.href);
    url.searchParams.set("mode", mode);
    window.history.replaceState(null, "", url);
    scope = "now";
    render();
}

function selectButton(group, key, value) {
    for (const button of find(group).children) {
        button.setAttribute("aria-pressed", String(button.dataset[key] === value));
    }
}

function describeChoice(frame, previous, step) {
    const { arm, reason } = frame;
    const name = MACHINES[arm];
    if (reason === "manual") return `你選了 ${name} 台。`;
    if (reason === "first") return `AI 先依序各試一次。這次輪到 ${name} 台。`;
    if (reason === "random") return `AI 從三台中隨機抽到 ${name} 台。`;
    if (reason === "fixed") return `AI 沿用訓練後的選擇，這次仍拉 ${name} 台。`;
    const ticket = Math.floor(rounds[step - 1].exploreDraw * 100);
    const threshold = Math.round(epsilon * 100);
    const draw = strategy === "epsilon"
        ? `AI 從 0～99 抽到 ${ticket}，${ticket < threshold ? "低於" : "達到或高於"}門檻 ${threshold}，` : "";
    if (reason === "explore") return `${draw}所以決定探索，從三台中抽到 ${name} 台。`;
    const best = leaders(previous);
    const choice = best.length > 1
        ? `${best.map((index) => MACHINES[index]).join("、")} 台並列最高，抽籤選了 ${name} 台。`
        : `${name} 台的實測中獎率最高（${percent(estimates(previous)[arm])}），所以選它。`;
    return `${draw || "AI "}利用已有的紀錄。${choice}`;
}

function renderDecision(frames, step) {
    const { arm, reward, counts, wins, score } = frames[step];
    const name = MACHINES[arm];
    const decision = find("decision");
    const title = find("update-title");
    const formula = find("formula");
    const explain = find("explain");
    const demoMode = mode === "demo";
    if (demoMode) {
        const learned = training[strategy].at(-1);
        const best = leaders(learned);
        title.textContent = "訓練結束時的實測中獎率";
        formula.textContent = estimates(learned).map((rate, index) => `${MACHINES[index]} ${percent(rate)}`).join("　");
        explain.textContent = `AI 固定選 ${MACHINES[best[0]]} 台。${best.length > 1 ? "多台並列時，AI 選代號最前面的一台。" : ""}機台下方的數字只統計展示這一局。`;
    }
    if (!step) {
        decision.textContent = mode === "manual"
            ? "三台的中獎率不同。你可以先各拉一次，再決定要繼續試別台，還是選目前最常中的那台。"
            : demoMode ? `AI 在這一局會連拉 ${MACHINES[frames[1].arm]} 台 100 次。` : "AI 目前還沒有任何紀錄。按「下一步」看第一次選擇。";
        if (!demoMode) {
            title.textContent = "實測中獎率怎麼算？";
            formula.textContent = "中獎次數 ÷ 拉動次數";
            explain.textContent = "每台分開算。還沒試過的機台顯示「—」，代表目前沒有資料。";
        }
        return;
    }
    const previous = frames[step - 1];
    const result = `第 ${step} 次 · ${name} 台${reward ? "中獎，得到 1 分" : "沒中，得到 0 分"}`;
    const heading = document.createElement("strong");
    heading.textContent = result;
    decision.replaceChildren(heading, describeChoice(frames[step], previous, step));
    if (step === PULLS) {
        decision.append(` 本場結束，共得到 ${score} 分。下方的「策略比賽」可以比較結果。`);
    }
    if (demoMode) return;
    title.textContent = `${name} 台的實測中獎率`;
    formula.textContent = `${wins[arm]} ÷ ${counts[arm]} = ${percent(wins[arm] / counts[arm])}`;
    const old = estimates(previous)[arm];
    explain.textContent = old === null ? `這是第一次拉 ${name} 台，一次結果還不足以判斷它的真實機率。`
        : `上次是 ${previous.wins[arm]} ÷ ${previous.counts[arm]}（${percent(old)}）。這次分母加 1，${reward ? "分子也加 1" : "分子不變"}。其他兩台的紀錄不變。`;
}

function renderChart() {
    selectButton("scope", "scope", scope);
    drawChart({ scope, mode, step: steps[mode], training, manual, demo, epsilon, swap });
}

function render(animate = false) {
    const step = steps[mode];
    const human = mode === "manual";
    const frames = human ? manual : mode === "learn" ? training[strategy] : demo;
    const frame = frames[step];
    const end = step === PULLS;
    selectButton("modes", "mode", mode);
    find("intro").textContent = modes[mode][1];
    find("side-title").textContent = modes[mode][0];
    find("seed").textContent = `第 ${seed} 場`;
    find("policy").hidden = human;
    find("policy-help").textContent = mode === "demo" ? "你可以切換先前的訓練策略，比較 AI 最後選了哪台。" : policyHelp[strategy];
    const settings = find(!human && strategy === "epsilon" ? "learning-settings" : "chart-settings");
    const slider = find("exploration");
    if (slider.parentElement !== settings) settings.append(slider);
    find("change").hidden = !swap;
    const changeNotice = {
        manual: "你可以觀察哪一台比較常中獎。",
        learn: "AI 仍保留前 50 次的紀錄。",
        demo: "AI 仍選擇訓練結束時決定的機台。",
    };
    find("change").textContent = step < 51
        ? "第 51 次起，最高與最低的中獎率會互換。"
        : `兩台機器已交換中獎率。${changeNotice[mode]}`;
    find("step").textContent = step;
    find("score").textContent = frame.score;
    find("progress").style.width = `${step}%`;
    find("playback").hidden = human;
    find("play").textContent = playing ? "暫停" : end ? "重播" : "播放";
    find("next").disabled = end;
    find("timeline").value = step;
    find("continue").textContent = human ? "看 AI 怎麼學 ›" : mode === "learn" ? "看訓練後的表現 ›" : "換我玩 ›";
    drawMachines({
        frame, step, manual: human, end, reveal: find("reveal").checked,
        rates: rounds[Math.max(0, step - 1)].rates, animate,
    });
    const recent = frames.slice(Math.max(1, step - 9), step + 1);
    find("recent").replaceChildren(...Array.from({ length: 10 }, (_, index) => {
        const item = document.createElement("li");
        const record = recent[index];
        if (record) {
            item.textContent = MACHINES[record.arm];
            item.className = record.reward ? "hit" : "miss";
            item.title = `第 ${step - recent.length + index + 1} 次拉 ${item.textContent} 台，${record.reward ? "中獎" : "沒中"}。`;
        }
        return item;
    }));
    renderDecision(frames, step);
    renderChart();
}

// 在練習裡複習時先暫停，關閉前導課後保留場次、模式與目前步數。
const reading = find("reading");
find("primer").onclick = (event) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    player.pause();
    const article = reading.querySelector("iframe");
    if (!article.hasAttribute("src")) article.src = event.currentTarget.href;
    reading.showModal();
};

find("modes").onclick = ({ target }) => {
    if (target.dataset.mode) changeMode(target.dataset.mode);
};
find("continue").onclick = () => changeMode({ manual: "learn", learn: "demo", demo: "manual" }[mode]);
find("scope").onclick = ({ target }) => {
    if (!target.dataset.scope) return;
    scope = target.dataset.scope;
    renderChart();
};
find("new").onclick = () => {
    seed = seed === 1000000 ? 1 : seed + 1;
    startGame();
};
find("swap").onchange = (event) => {
    swap = event.target.checked;
    rounds = environment(seed, swap);
    // 保留手動選台順序，只改變環境，方便比較同一連串選擇的結果。
    const choices = manual.slice(1);
    manual = [initialFrame()];
    choices.forEach(({ arm }, index) => {
        manual.push(pull(manual.at(-1), arm, "manual", rounds[index].rewards[arm]));
    });
    refreshTraining();
};
find("reveal").onchange = () => render();
find("reset").onclick = () => {
    player.pause();
    steps[mode] = 0;
    if (mode === "manual") manual = [initialFrame()];
    scope = "now";
    render();
};
find("strategy").onchange = (event) => {
    strategy = event.target.value;
    refreshTraining();
};
find("epsilon").oninput = (event) => {
    epsilon = Number(event.target.value) / 100;
    find("percent").textContent = percent(epsilon);
    refreshTraining();
};
find("speed").onchange = (event) => player.setSpeed(Number(event.target.value));
find("timeline").oninput = (event) => {
    player.pause();
    steps[mode] = Number(event.target.value);
    render();
};
find("next").onclick = () => {
    player.pause();
    advance();
};
find("play").onclick = () => {
    if (playing) {
        player.pause();
    } else {
        if (steps[mode] === PULLS) steps[mode] = 0;
        advance();
        if (steps[mode] < PULLS) player.play();
    }
};
startGame();
