import { createPlayer } from "../player.js";
import { createMachines, percent } from "./machines.js";
import { highlight } from "./highlight.js";
import { demonstration, environment, estimates, initialFrame, MACHINES, PULLS, pull, run, updateValue } from "./model.js";

const get = (id) => document.getElementById(id);
const modes = {
    manual: "你有 100 次機會。點一台就拉一次，看看同一串中獎紀錄會讓兩種方法算出什麼結果。",
    learn: "按「下一步」看 AI 怎麼選。切換估計方法會切換整段訓練紀錄，兩個 AI 可能從很早就開始選不同台。",
    demo: "AI 先訓練 100 次，再固定拉估計最高的機台。同分時選代號最前面的一台。展示會重新抽獎，AI 不再調整估計。",
};
const requested = new URLSearchParams(location.search).get("mode");
let mode = Object.hasOwn(modes, requested) ? requested : "manual";
let method = "fixed";
let seed = 15;
let alpha = 0.1;
let rounds, training, demo;
let manual = [initialFrame()];
let playing = false;
const steps = { manual: 0, learn: 0, demo: 0 };
const drawMachines = createMachines(get("machines"), (arm) => {
    if (mode !== "manual" || steps.manual === PULLS) return;
    const reward = rounds[steps.manual].rewards[arm];
    manual.push(pull(manual.at(-1), arm, "manual", reward));
    steps.manual++;
    render(true);
});
const player = createPlayer({
    onTick: advance,
    onPlayingChange(value) {
        playing = value;
        get("play").textContent = value ? "暫停" : steps[mode] === PULLS ? "重播" : "播放";
    },
});
player.setSpeed(3);

function showCode() {
    const value = alpha.toFixed(2);
    const result = updateValue(0.8, 0, alpha).toFixed(3);
    const lines = [
        ["", "js/bandit/model.js:71–74 updateValue() 在第 101 次更新這台的估計值。"],
        ["double updateValue(double previous, int reward, double alpha) {", `舊估計是 0.8，獎勵是 0，步長是 ${value}。`],
        ["    double error = reward - previous;", "這次比原本預期少了 0.8 分。"],
        ["    double change = alpha * error;", `模型把估計值下調 ${(alpha * 0.8).toFixed(3)}。`],
        ["    return previous + change;", `函式回傳新的估計值 ${result}。`],
        ["}", ""],
        [`updateValue(0.8, 0, ${value});`, "這台第 101 次沒中。"],
        ["", `→ ${result}，模型估計中獎率為 ${percent(Number(result))}。`],
    ];
    get("learning-code").replaceChildren(...lines.map(([source, note]) => {
        const row = document.createElement("span");
        row.className = "code-line";
        if (source) row.append(highlight(source));
        if (note) {
            const comment = document.createElement("span");
            comment.className = "comment";
            comment.textContent = "// " + note;
            row.append(comment);
        }
        return row;
    }));
}

function example() {
    const misses = Number(get("misses").value);
    get("miss-count").textContent = misses + " 次";
    get("miss").disabled = misses === 10;
    get("miss").textContent = misses === 10 ? "已拉完 10 次" : "再拉一次";
    get("alpha-value").textContent = alpha.toFixed(2);
    const average = 80 / (100 + misses);
    let fixed = 0.8;
    let previous = fixed;
    for (let i = 0; i < misses; i++) {
        previous = fixed;
        fixed = updateValue(fixed, 0, alpha);
    }
    for (const [id, value] of Object.entries({ average, fixed })) {
        get(id).textContent = percent(value);
        get(id).parentNode.querySelector("span").style.width = percent(value);
    }
    get("average-math").textContent = `每次結果都占相同比重。模型用 80 ÷ ${100 + misses} 算出 ${percent(average)}。`;
    get("fixed-math").textContent = misses
        ? `這次沒中，模型把上次估計的 ${percent(previous)} 乘以 ${percent(1 - alpha)}，得到約 ${percent(fixed)}。`
        : "兩邊都先採用原本的 80%。按「再拉一次」觀察第一次沒中時的差距。";
    get("takeaway").textContent = `α 決定最新一次結果占多少。每次更新後，舊估計還占 ${percent(1 - alpha)}。`
        + (misses ? `連續 ${misses} 次沒中後，起初的 80% 只保留了 ${percent((1 - alpha) ** misses)}，所以現在估計約為 ${percent(fixed)}。` : "");
}

// 表格只在條件改變時重算。兩種方法使用相同的環境，但各自依自己的紀錄選台。
function compare() {
    const swap = get("swap").checked;
    const totals = { average: [0, 0], fixed: [0, 0] };
    for (let game = 1; game <= 100; game++) {
        const turns = environment(game, swap);
        for (const key of Object.keys(totals)) {
            const frames = run(turns, "epsilon", 0.2, key === "fixed" ? alpha : null);
            totals[key][0] += frames[50].score;
            totals[key][1] += frames.at(-1).score;
        }
    }
    get("conditions").textContent = `本次${swap ? "從第 51 次起交換最高和最低中獎率" : "全程維持機率不變"}。固定步長採用 α = ${alpha.toFixed(2)}。淡色欄顯示後半場的得分。`;
    get("results").replaceChildren();
    for (const mean of [false, true]) {
        for (const key of Object.keys(totals)) {
            const halfway = training[key][50].score;
            const end = training[key].at(-1).score;
            const [first, total] = mean ? totals[key] : [halfway, end];
            const scores = [first, total - first, total].map((value) => mean ? (value / 100).toFixed(2) : value);
            const row = get("results").insertRow();
            const group = mean ? "前 100 場平均" : `第 ${seed} 場`;
            for (const value of [group, key === "fixed" ? "固定步長" : "樣本平均", ...scores]) {
                row.insertCell().textContent = value;
            }
        }
    }
    const difference = (points) => points === 0 ? "兩種方法同分"
        : `固定步長比樣本平均${points > 0 ? "多" : "少"}拿 ${Number(Math.abs(points).toFixed(2))} 分`;
    const second = (frames) => frames.at(-1).score - frames[50].score;
    const gap = totals.fixed[1] - totals.fixed[0] - totals.average[1] + totals.average[0];
    get("summary").textContent = `只看後半場，第 ${seed} 場${difference(second(training.fixed) - second(training.average))}。把第 1～100 場的後半場取平均，${difference(gap / 100)}。`;
}

function refresh() {
    player.pause();
    rounds = environment(seed, get("swap").checked);
    training = { average: run(rounds, "epsilon", 0.2), fixed: run(rounds, "epsilon", 0.2, alpha) };
    demo = Object.fromEntries(Object.keys(training).map((key) => [key, demonstration(seed, rounds, training[key])]));
    // 變更交換規則時保留使用者原先的選台順序。
    const choices = manual.slice(1);
    manual = [initialFrame()];
    choices.forEach(({ arm }, i) => manual.push(pull(manual.at(-1), arm, "manual", rounds[i].rewards[arm])));
    example();
    showCode();
    compare();
    render();
}

function describe(frames, step) {
    const frame = frames[step];
    const { arm, reward, reason } = frame;
    const name = MACHINES[arm];
    const selected = method === "fixed" ? "固定步長" : "樣本平均";
    get("side-title").textContent = mode === "manual" ? "兩種方法怎麼算？" : "用哪種方法訓練？";
    get("methods").hidden = mode === "manual";
    const decision = get("decision");
    const title = get("formula-title");
    const formula = get("formula");
    const explain = get("explain");
    if (mode === "demo") {
        decision.textContent = `AI 用${selected}訓練後，決定一直選 ${MACHINES[frames[1].arm]} 台。`;
        title.textContent = "訓練結束時的估計值";
        formula.textContent = estimates(training[method].at(-1)).map((value, i) => MACHINES[i] + " " + percent(value)).join("　");
        explain.textContent = "機台下方只統計這一局的新結果。你可以切換方法，看看另一個 AI 最後選哪台。";
        return;
    }
    if (!step) {
        decision.textContent = mode === "manual" ? "點選一台開始。中獎得 1 分，沒中得 0 分。"
            : "AI 先把三台各拉一次。接著每次有 20% 的機率隨機選台，另有 80% 的機率選估計值最高的機台。";
        title.textContent = "每台都各自保留一份紀錄";
        formula.textContent = `固定步長 α = ${alpha.toFixed(2)}`;
        explain.textContent = "第一筆獎勵決定起點。之後只有選到這台，這台的估計值才會改變。";
        return;
    }
    const before = frames[step - 1];
    const why = {
        manual: "你選了", first: "AI 依序試玩，輪到", explore: "AI 這次探索，抽到",
        exploit: `AI 按${selected}估計，選了估計值最高的`,
    };
    decision.textContent = `第 ${step} 次，${why[reason]} ${name} 台${reason === "exploit" ? "（拉之前估計為 " + percent(estimates(before)[arm]) + "，並列時抽籤）" : ""}，這次${reward ? "中了" : "沒中"}。`;
    title.textContent = `${name} 台這次拿到 ${reward} 分`;
    const average = `樣本平均用 ${frame.wins[arm]} ÷ ${frame.counts[arm]} 算出 ${percent(frame.wins[arm] / frame.counts[arm])}。`;
    const old = estimates(before)[arm];
    if (old === null) {
        formula.textContent = `模型先把估計值設為 ${percent(reward)}。`;
        explain.textContent = "這是第一次拉這台。只有一筆結果，還很難看出真實機率。";
    } else if (mode === "manual") {
        let value = null;
        for (const record of frames.slice(1)) {
            if (record.arm === arm) value = updateValue(value, record.reward, alpha);
        }
        formula.textContent = average;
        explain.textContent = `固定步長把最新結果的權重設為 ${percent(alpha)}，估計值為 ${percent(value)}。兩種方法用的是你拉這台的同一串結果。`;
    } else if (method === "average") {
        formula.textContent = average;
        explain.textContent = `原本估計為 ${percent(old)}。最新這筆占全部 ${frame.counts[arm]} 筆中的一筆。`;
    } else {
        formula.textContent = `${percent(old)} + ${alpha.toFixed(2)} × (${percent(reward)} − ${percent(old)}) ≈ ${percent(estimates(frame)[arm])}`;
        explain.textContent = `模型保留舊估計的 ${percent(1 - alpha)}，再加上這次獎勵的 ${percent(alpha)}。另外兩台的估計不變。`;
    }
}

function render(animate = false) {
    const step = steps[mode];
    const human = mode === "manual";
    const frames = human ? manual : mode === "learn" ? training[method] : demo[method];
    const frame = frames[step];
    const end = step === PULLS;
    for (const button of get("modes").children) button.setAttribute("aria-pressed", button.dataset.mode === mode);
    for (const button of get("methods").children) button.setAttribute("aria-pressed", button.dataset.method === method);
    get("intro").textContent = modes[mode];
    get("step").textContent = step;
    get("seed").textContent = `第 ${seed} 場`;
    get("score").textContent = frame.score;
    get("progress").style.width = step + "%";
    get("change").textContent = !get("swap").checked ? "這場的中獎率全程固定。"
        : step < 51 ? "第 51 次起，最高與最低的中獎率會互換。" : "機台已交換機率。AI 收不到通知。";
    drawMachines({ frame, step, manual: human, end, reveal: get("reveal").checked,
        rates: rounds[Math.max(0, step - 1)].rates, animate });
    const fixed = mode === "learn" && method === "fixed";
    get("caption").textContent = fixed ? `機台下方顯示固定步長（α = ${alpha.toFixed(2)}）算出的估計值。長條越長，AI 越看好這台。`
        : "機台下方顯示這一局的實測中獎率。長條越長，這台中獎的比例越高。";
    get("playback").hidden = human;
    get("timeline").value = step;
    get("play").textContent = playing ? "暫停" : end ? "重播" : "播放";
    get("next").disabled = end;
    get("continue").textContent = human ? "看 AI 怎麼學 ›" : mode === "learn" ? "看訓練後的表現 ›" : "換我玩 ›";
    describe(frames, step);
}

function changeMode(next) {
    player.pause();
    mode = next;
    const url = new URL(location.href);
    url.searchParams.set("mode", next);
    window.history.replaceState(null, "", url);
    render();
}

function advance() {
    if (steps[mode] === PULLS || mode === "manual") return;
    steps[mode]++;
    if (steps[mode] === PULLS) player.pause();
    render(true);
}

function seek(step) {
    player.pause();
    steps[mode] = step;
    render();
}

get("new").onclick = () => {
    seed = seed === 1000000 ? 1 : seed + 1;
    steps.learn = steps.manual = steps.demo = 0;
    manual = [initialFrame()];
    refresh();
};
get("reset").onclick = () => {
    if (mode === "manual") manual = [initialFrame()];
    seek(0);
};
get("swap").onchange = refresh;
get("reveal").onchange = () => render();
get("alpha").oninput = () => {
    alpha = Number(get("alpha").value) / 100;
    refresh();
};
get("misses").oninput = example;
get("restart").onclick = () => {
    get("misses").value = 0;
    example();
};
get("miss").onclick = () => {
    get("misses").stepUp();
    example();
};
get("modes").onclick = ({ target }) => {
    if (target.dataset.mode) changeMode(target.dataset.mode);
};
get("methods").onclick = ({ target }) => {
    if (!target.dataset.method) return;
    method = target.dataset.method;
    seek(steps[mode]);
};
get("continue").onclick = () => changeMode({ manual: "learn", learn: "demo", demo: "manual" }[mode]);
get("timeline").oninput = () => seek(Number(get("timeline").value));
get("jump").onclick = () => seek(50);
get("next").onclick = () => {
    player.pause();
    advance();
};
get("play").onclick = () => {
    if (playing) return player.pause();
    if (steps[mode] === PULLS) steps[mode] = 0;
    advance();
    if (steps[mode] < PULLS) player.play();
};
get("primer").onclick = (event) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    player.pause();
    const article = get("reading").querySelector("iframe");
    if (!article.hasAttribute("src")) article.src = event.currentTarget.href;
    get("reading").showModal();
};
refresh();
