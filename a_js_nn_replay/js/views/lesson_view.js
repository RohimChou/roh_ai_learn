import { showForward, showUpdate } from "./forward_update.js";
import { showBackwardStep } from "./backward_steps.js";
import { showPredictionLoss } from "./prediction_loss.js";
import * as d3 from "d3";
import { forward, learnOne, mapToParameters } from "../single_sample.js";

const format = (value) => String(Number(value.toFixed(6)));
const stages = ["算出兩顆神經元的輸出", "算出預測與損失", "從損失往回算", "從預測值 ŷ 算回輸出層的五個梯度",
    "看 z1 和 z2 怎麼影響 n1 和 n2", "算出 a、b、c、d 各自的梯度", "一起更新七個參數"];
const stepLabels = ["算 n1、n2", "算 ŷ 和 L", "找出斜率", "追查 ŷ 怎麼變", "通過 ReLU", "回到 ax + b", "更新並驗算"];
const last = stages.length - 1;
const MIN_LOSS_TOP = 0.1;   // 損失圖縱軸上限的最小值
const gradientStepFor = name => ["out1", "out2", "bias"].includes(name) ? 3 : 5;

export function createLesson(history, pauseReplay) {
    const replay = document.getElementById("app");
    const open = document.createElement("button");
    open.className = "lesson-open";
    open.textContent = "單筆學習 · 反向傳播教學";
    replay.querySelector(".controls").append(open);

    const lesson = document.createElement("main");
    lesson.className = "lesson page-width";
    lesson.hidden = true;
    document.body.append(lesson);
    const initial = mapToParameters(history.frames[0]);
    const names = Object.keys(initial);
    const { samples, stepSize } = history;
    let parameters = { ...initial };
    const query = new URLSearchParams(location.search);
    const requestedStep = Number(query.get("step"));
    let step = Number.isInteger(requestedStep) && requestedStep >= 1 && requestedStep <= last + 1 ? requestedStep - 1 : 0;
    let timer = null;
    lesson.innerHTML = `
        <header><button id="back">‹ 訓練重播</button><strong>07 倒 V　反向傳播（Backpropagation）</strong>
        <label>選一筆資料 <select id="example">${samples.map(({ x, y }, index) =>
            `<option value="${index}" ${x === 2 ? "selected" : ""}>x = ${x}，y = ${y}</option>`).join("")}</select></label>
        <button id="reset">重置初始值</button></header>
        <div class="lesson-grid">
            <figure>
                <nav><button id="previous">上一步</button><button id="next">下一步 ›</button>
                <button id="auto">自動播放</button><span id="count"></span></nav>
                <div id="steps"></div>
                <div id="phase"></div>
                <div class="lesson-scroll"><svg id="flow" viewBox="0 -85 870 430" aria-label="偏差 b 加進 z1，d 加進 z2，bias 加進預測值 ŷ"></svg></div>
                <div id="explain" aria-live="polite"></div>
                <section id="prediction-loss"></section>
                <p id="table-guide"></p>
                <div class="lesson-scroll"><table id="changes"></table></div>
                <button id="proceed"></button>
            </figure>
            <div class="lesson-side">
            <figure>
                <strong>參數試算｜只改一個參數，損失會怎麼變？</strong>
                <header><select id="parameter" aria-label="選擇參數">${names.map(name =>
                    `<option>${name}</option>`).join("")}</select><input type="range" id="adjust" min="-3" max="3" step="0.005" aria-label="調整參數"><output id="value"></output></header>
                <div id="slope"></div><svg id="bowl" viewBox="0 -12 400 210"></svg>
                <p>橘色虛線是橘點那裡的坡度（slope）。它往右上斜，參數就要變小；往右下斜，參數就要變大；是平的，參數就不用動。</p>
                <p>你可以點選左圖的權重或偏差，再拖動滑桿，教學會回到第 1 步。</p>
                <strong id="prediction"></strong><svg id="curve" viewBox="0 -12 400 200"></svg>
                <small>虛線畫出正解，藍線畫出模型預測。更新後，灰線保留原本的預測。</small>
            </figure>
            <figure class="concept">
                <strong>每個 x 的損失｜模型在哪些資料上猜得比較差？</strong>
                <svg id="sample-bowl" viewBox="0 -12 400 200"></svg>
                <small>越高代表猜得越差，橘點是現在選的這筆資料。更新後，灰線保留原本的損失。</small>
                <h3>訓練要往哪個碗的低處走？</h3>
                <table>
                    <tr><th>哪個碗</th><th>橫軸</th><th>能往低處走嗎？</th></tr>
                    <tr><td>最上面那張</td><td>參數（例：a）</td><td>可以，模型能調整參數</td></tr>
                    <tr><td>這一張</td><td>x</td><td>不行，x 是資料給的</td></tr>
                </table>
                <p>模型在<strong>參數的碗</strong>裡往下走，猜得越來越準，<strong>x 的碗</strong>就會被壓平。</p>
                <h3>反向傳播只看坡度，不負責走</h3>
                <p>想像你蒙著眼睛站在參數的碗裡，想走到最低點：</p>
                <ol>
                    <li><strong>反向傳播（第 3～6 步）</strong>：用腳感覺坡往哪邊斜，也就是算出梯度。</li>
                    <li><strong>梯度下降（gradient descent，第 7 步）</strong>：往下坡跨一小步，也就是更新參數。</li>
                    <li><strong>訓練</strong>：重複前面兩件事。</li>
                </ol>
            </figure>
            </div>
        </div>`;
    const find = (id) => lesson.querySelector("#" + id);
    const selected = find("parameter");
    const slider = find("adjust");

    function pause() {
        clearInterval(timer);
        timer = null;
        find("auto").textContent = "自動播放";
    }

    function render() {
        const sample = samples[find("example").value];
        const before = learnOne(parameters, sample, stepSize);
        const current = step === last ? before.updated : parameters;
        const result = step === last ? learnOne(current, sample, stepSize) : before;
        const name = selected.value;
        if (step === last) pause();
        find("previous").disabled = step === 0;
        find("next").disabled = step === last;
        find("count").textContent = `${step + 1} / ${stages.length}`;
        find("steps").innerHTML = stages.map((title, index) =>
            `<button aria-current="${index === step ? "step" : "false"}" title="${title}">${index + 1} · ${stepLabels[index]}</button>`).join("");
        find("steps").querySelectorAll("button").forEach((button, index) => button.onclick = () => seek(index));
        find("phase").textContent = step < 2 ? "前向傳播（Forward）｜從左往右算出預測和損失。" :
            step < last ? "反向傳播（Backward）｜從右往左算梯度，七個參數都先保持原值。" :
            "更新（Update）｜模型一起調整七個參數，再用同一筆資料驗算。";
        drawFlow(find("flow"), sample, current, result, step);
        const { prediction, loss, error, incoming, gradients } = before;
        const questions = [
            `這筆資料的輸入 x 是 ${sample.x}，正解 y 是 ${sample.y}。兩顆神經元各自會輸出多少？`,
            `上一步算出 n1 = ${format(before.n1)}、n2 = ${format(before.n2)}。把它們合起來，模型離正解還差多少？`,
            `模型預測 ŷ = ${format(prediction)}，正解 y = ${sample.y}，損失 L = ${format(loss)}。光看損失，能知道該把 ŷ 調高還是調低嗎？`,
            `第 3 步算出 ∂L/∂ŷ = ${format(error)}。這一步先看 out1 和 n1 各自怎麼影響預測值 ŷ，再算它們怎麼影響損失 L。`,
            `第 4 步算出 ∂L/∂n1 = ${format(incoming[0])}、∂L/∂n2 = ${format(incoming[1])}。當 z1、z2 改變時，n1、n2 會跟著變嗎？`,
            `第 5 步算出 ∂L/∂z1 = ${format(gradients.b)}、∂L/∂z2 = ${format(gradients.d)}。回到 z1 = ax + b 和 z2 = cx + d，改動哪個參數會影響損失？`,
            `第 4 步和第 6 步分別算出三個和四個參數的梯度。用這七個梯度更新一次後，模型有沒有猜得更準？`,
        ];
        find("explain").innerHTML = `<strong>${stages[step]}</strong><div>${questions[step]}</div>`;
        const experiment = find("prediction-loss");
        if (step < 2) {
            showForward(experiment, step, sample, initial, parameters, before, format);
        } else if (step === 2) {
            showPredictionLoss(experiment, sample.y, before, pause, format);
        } else if (step < last) {
            showBackwardStep(experiment, step, sample, parameters, before, pause, format);
        } else {
            showUpdate(experiment, sample, parameters, before, result, stepSize, name, format);
        }
        find("table-guide").textContent = step === last
            ? "表格用更新前的梯度算出新值。點選任一參數，查看它在上方的更新算式。"
            : "表格會逐步填入算好的梯度。「·」表示還沒算到，0 表示已經算出結果為零。";
        find("proceed").textContent = step === last ? "回到第 1 步，重看這次試算" : `第 ${step + 2} 步 · ${stages[step + 1]} ›`;
        const row = (label, content) => `<tr><th>${label}</th>${names.map(key =>
            `<td class="${key === name ? "chosen" : ""}">${content(key)}</td>`).join("")}</tr>`;
        find("changes").innerHTML = row("參數", key => `<button>${key}</button>`) +
            row("原值", key => format(parameters[key])) +
            row("梯度", key => step >= gradientStepFor(key) ? format(before.gradients[key]) : "·") +
            row("更新後", key => step === last ? format(current[key]) : "·");
        find("changes").querySelectorAll("button").forEach(button => button.onclick = () => {
            selected.value = button.textContent;
            render();
        });
        slider.value = parameters[name];
        find("value").textContent = "原值 " + format(parameters[name]);
        const gradient = before.gradients[name];
        const direction = gradient === 0 ? "保持不動" : gradient > 0 ? "減小" : "增大";
        const gradientStep = gradientStepFor(name);
        find("slope").textContent = step < gradientStep
            ? `固定 x = ${sample.x} 和其他六個參數。如果 ${name} 換成別的數字，Loss 會變成多少？`
            : step === last
            ? `更新前，${name} 的梯度是 ${format(gradient)}。這次更新把 ${name} 從 ${format(parameters[name])} 調到 ${format(current[name])}。`
            : `只改 ${name} 時，損失對 ${name} 的斜率是 ${format(gradient)}。第 7 步會讓 ${name} ${direction}。`;
        find("prediction").textContent = `當 x = ${sample.x}，模型預測 ${format(result.prediction)}，正解是 ${sample.y}。`;
        // 損失圖只分析更新前的一個參數, 預測圖才比較整組參數更新前後的差別。
        const lossAt = value => (forward({ ...parameters, [name]: value }, sample.x).prediction - sample.y) ** 2 / 2;
        plot(find("bowl"), lossAt, parameters[name], name, { gradient });
        const answer = x => -Math.abs(x);
        const predictWith = weights => x => forward(weights, x).prediction;
        const sampleLossWith = weights => x => (predictWith(weights)(x) - answer(x)) ** 2 / 2;
        plot(find("curve"), predictWith(current), sample.x, "x",
            { answer, previous: step === last ? predictWith(parameters) : null });
        plot(find("sample-bowl"), sampleLossWith(current), sample.x, "x",
            { previous: step === last ? sampleLossWith(parameters) : null });
    }

    function seek(index) {
        pause();
        step = index;
        render();
    }

    open.onclick = () => {
        pauseReplay();
        replay.hidden = true;
        lesson.hidden = false;
        render();
    };
    find("back").onclick = () => {
        pause();
        lesson.hidden = true;
        replay.hidden = false;
    };
    find("proceed").onclick = () => {
        seek(step === last ? 0 : step + 1);
        lesson.scrollIntoView();
    };
    find("previous").onclick = () => seek(step - 1);
    find("next").onclick = () => seek(step + 1);
    find("example").onchange = () => seek(0);
    find("flow").onclick = (event) => {
        const key = event.target.closest("[data-weight]")?.dataset.weight;
        if (key) {
            selected.value = key;
            render();
        }
    };
    selected.onchange = render;
    slider.oninput = () => {
        parameters[selected.value] = Number(slider.value);
        seek(0);
    };
    find("reset").onclick = () => {
        parameters = { ...initial };
        seek(0);
    };
    find("auto").onclick = () => {
        if (timer !== null) return pause();
        if (step === last) seek(0);
        find("auto").textContent = "暫停";
        timer = setInterval(() => {
            step++;
            render();
        }, 3200);
    };
    if (query.get("mode") === "learn") open.click();
}

function drawFlow(svg, sample, weights, result, step) {
    const backward = step >= 2 && step <= 5;
    const color = backward ? "var(--negative)" : "var(--positive)";
    const parts = [];
    function node(x, y, title, value, calculation = "", closed = false) {
        const width = calculation ? 140 : title === "f(x)" ? 74 : 98;
        const height = calculation ? 84 : 58;
        parts.push(`<g transform="translate(${x},${y})">
            <rect x="${-width / 2}" y="${-height / 2}" width="${width}" height="${height}" rx="12"
                fill="var(--page)" stroke="${closed ? "var(--track)" : color}"/>
            <text y="${calculation ? -18 : -6}">${title}</text>
            ${calculation ? `<text y="5"${title.startsWith("z") ? ' class="align-right"' : ""}>${calculation}</text>` : ""}
            <text y="${calculation ? 28 : 15}" class="strong">${value}</text></g>`);
    }
    function edge(start, end, label, active, blocked = false, key = "") {
        // 算 a、c 的梯度時停在權重, 避免把參數梯度畫成 x 的梯度。
        const target = step === 5 && ["a", "c"].includes(key) ? [(start[0] + end[0]) / 2, (start[1] + end[1]) / 2] : start;
        const [from, to] = backward ? [end, target] : [start, end];
        const path = `M${from.join(",")} L${to.join(",")}`;
        const midX = (start[0] + end[0]) / 2;
        const midY = (start[1] + end[1]) / 2;
        parts.push(`<path d="${path}" stroke="${active ? color : "var(--track)"}" stroke-width="${active ? 3 : 1.5}" marker-end="url(#tip)"/>
            <text class="halo" data-weight="${key}" x="${midX}" y="${midY - 10}">${label}</text>`);
        if (active && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
            parts.push(`<circle r="5" fill="${color}"><animateMotion path="${path}" dur="1.35s" repeatCount="indefinite"/>
                ${blocked ? '<animate attributeName="opacity" values="1;1;0;0" dur="1.35s" repeatCount="indefinite"/>' : ""}</circle>`);
        }
    }
    // 偏差直接加進節點。反向傳播時, 梯度乘 1 傳回各自的偏差。
    function biasNode(key, x, y, destinationY) {
        const outputBias = key === "bias";
        const gradientStep = outputBias ? 3 : 5;
        const showGradient = backward && step >= gradientStep;
        const active = step === (outputBias ? 1 : 0) || step === gradientStep;
        const startY = y + Math.sign(destinationY - y) * 27;
        const caption = showGradient ? `∂L/∂${key} = ${format(result.gradients[key])}` : "偏差（bias）";
        edge([x, startY], [x, destinationY], "", active && (!backward || result.gradients[key] !== 0));
        parts.push(`<text class="strong" x="${x + 25}" y="${(startY + destinationY) / 2 + 5}">${backward ? "× 1" : "+"}</text>
            <g class="bias-node" data-weight="${key}" transform="translate(${x},${y})">
                <rect x="-78" y="-27" width="156" height="54" rx="12" stroke="${active ? color : "var(--track)"}"/>
                <text class="strong" y="-4">${key} = ${format(weights[key])}</text>
                <text y="16">${caption}</text>
            </g>`);
    }
    biasNode("b", 252, -49, 10);
    biasNode("d", 252, 309, 250);
    biasNode("bias", 686, 32, 101);
    [52, 208].forEach((y, index) => {
        const number = index + 1;
        const input = index ? "c" : "a";
        const bias = index ? "d" : "b";
        const output = "out" + number;
        const z = result["z" + number];
        const active = z > 0;
        const passed = result.gradients[bias];
        const inputLabel = step === 5 ? "∂L/∂" + input + " = " + format(result.gradients[input]) : input + " = " + format(weights[input]);
        edge([81, 130], [182, y], inputLabel, step === 0 || (step === 5 && passed !== 0), false, input);
        edge([322, y], [380, y], backward ? "× " + Number(active) : "ReLU", step === 0 || step === 4, !active);
        edge([520, y], [636, 130], output + " = " + format(weights[output]), step === 1 || step === 3, false, output);

        // 梯度傳到節點時才換掉前向算式, 讓讀者看見梯度在哪一步被擋住。
        if (backward && step >= 4) {
            node(252, y, `∂L/∂z${number}`, format(passed), `${format(result.incoming[index])} × ${Number(active)}`);
        } else {
            const offset = (weights[bias] < 0 ? "− " : "+ ") + format(Math.abs(weights[bias]));
            node(252, y, `z${number} = ${input}x + ${bias}`, format(z), `${format(weights[input])} × ${sample.x} ${offset}`);
        }
        if (backward && step >= 3) {
            node(450, y, `∂L/∂n${number}`, format(result.incoming[index]), `${format(result.error)} × ${format(weights[output])}`, !active);
        } else {
            node(450, y, `n${number} = ReLU(z${number})`, format(result["n" + number]), `max(0, ${format(z)})`, !active);
        }
    });
    edge([736, 130], [766, 130], "", step === 1 || step === 2);
    node(43, 130, "f(x)", sample.x);
    node(686, 130, backward ? "∂L/∂ŷ" : "預測值 ŷ", step ? format(backward ? result.error : result.prediction) : "?");
    node(816, 130, "Loss", step ? format(result.loss) : "?");
    svg.innerHTML = `<defs><marker id="tip" viewBox="0 0 10 10" refX="10" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto"><path d="M0,0 L10,5 L0,10Z" fill="var(--ink-soft)"/></marker></defs>${parts.join("")}`;
    // 拖動參數後可能出現多位小數, 只縮短超過方框寬度的算式。
    for (const text of svg.querySelectorAll("g text")) {
        const available = text.parentNode.querySelector("rect").width.baseVal.value - 10;
        if (text.getComputedTextLength() > available) {
            text.setAttribute("textLength", available);
            text.setAttribute("lengthAdjust", "spacingAndGlyphs");
        }
    }
    // z1、z2 的數字算式靠右, 對齊上一行公式的右邊。例：1 × 2 + 0 對齊 z1 = ax + b
    // 算式比公式長時改為置中, 避免超出方框左邊。
    for (const text of svg.querySelectorAll(".align-right")) {
        const titleWidth = text.previousElementSibling.getComputedTextLength();
        text.setAttribute("x", Math.max(titleWidth, text.getComputedTextLength()) / 2);
        text.setAttribute("text-anchor", "end");
    }
}

// 三張圖共用橫軸範圍: 損失對一個參數、預測對 x、損失對 x。
// 有給 answer (正解) 的是預測圖, 其他兩張是損失圖; 有給 gradient 才畫斜率; previous 是更新前的線。
function plot(svg, evaluate, position, label, { gradient = null, answer = null, previous = null }) {
    const lossChart = answer === null;
    const domain = d3.range(-120, 121).map(index => index / 40);
    const points = domain.map(value => [value, evaluate(value)]);
    const reference = lossChart ? [] : domain.map(value => [value, answer(value)]);
    const old = previous ? domain.map(value => [value, previous(value)]) : [];
    const values = [...points, ...reference, ...old].map(point => point[1]);
    const horizontal = d3.scaleLinear([-3, 3], [48, 366]);
    // 損失很小時, 縱軸至少留到 0.1, 不然自動放大後, 已經壓平的碗看起來還是很深。
    const top = Math.max(lossChart ? MIN_LOSS_TOP : 0, ...values);
    const vertical = d3.scaleLinear([Math.min(0, ...values), top], [155, 14]).nice();
    const chart = d3.select(svg);
    chart.selectAll("*").remove();
    chart.append("g").attr("transform", "translate(0,155)").call(d3.axisBottom(horizontal).ticks(7));
    chart.append("g").attr("transform", "translate(48,0)").call(d3.axisLeft(vertical).ticks(4).tickSize(-318));
    chart.append("text").attr("x", 400).attr("y", 152).attr("text-anchor", "end").text(label);
    const line = d3.line().x(point => horizontal(point[0])).y(point => vertical(point[1]));
    function draw(data, color, dash) {
        chart.append("path").attr("d", line(data)).attr("stroke", color).attr("stroke-width", 2)
            .attr("fill", "none").attr("stroke-dasharray", dash);
    }
    draw(old, "var(--track)");
    draw(reference, "var(--ink)", "4 4");
    draw(points, "var(--positive)");
    const value = evaluate(position);
    if (gradient !== null) {
        const span = Math.min(0.85, vertical.domain()[1] / (4 * Math.abs(gradient)));
        const offsets = [Math.max(-span, -3 - position), Math.min(span, 3 - position)];
        draw(offsets.map(offset => [position + offset, value + gradient * offset]), "var(--negative)", "5 3");
    }
    if (lossChart) {
        chart.append("text").attr("x", 366).attr("y", 4).attr("text-anchor", "end").attr("class", "halo now")
            .text(`● 現在 ${label} = ${format(position)}，Loss = ${format(value)}`);
    }
    if (gradient !== null) annotateBowl(chart, points, label, horizontal, vertical);
    chart.append("text").attr("x", 4).attr("y", 4).attr("class", "strong").text(lossChart ? "Loss" : "ŷ");
    chart.append("circle").attr("cx", horizontal(position)).attr("cy", vertical(value)).attr("r", 5).attr("fill", "var(--negative)");
}

/** 在「損失對參數」的圖上, 標出平的那一段和最低點 */
function annotateBowl(chart, points, label, horizontal, vertical) {
    // 找最長的平坦區段。例: a ≤ 0 時門關著, Loss 一直是 2
    let flat = { start: 0, end: 0 };
    let start = 0;
    points.forEach(([, loss], index) => {
        if (Math.abs(loss - points[start][1]) > 1e-9) start = index;
        if (index - start > flat.end - flat.start) flat = { start, end: index };
    });
    const [left, right] = [horizontal(points[flat.start][0]), horizontal(points[flat.end][0])];
    const isAllFlat = flat.end - flat.start === points.length - 1;
    // 平的那段太短就放不下字
    if (right - left > 100) {
        const y = vertical(points[flat.start][1]);
        chart.append("text").attr("x", (left + right) / 2).attr("y", y > 110 ? y - 10 : y + 18)
            .attr("text-anchor", "middle").attr("class", "halo")
            .text(isAllFlat ? `這筆資料不受 ${label} 影響，Loss 都一樣` : "門關著，Loss 不變");
    }

    // 最低點在平坦區段或圖的邊緣時, 沒有單一的答案, 就不標
    const lowest = d3.leastIndex(points, (one, other) => one[1] - other[1]);
    const isOnFlat = flat.end - flat.start > 1 && lowest >= flat.start && lowest <= flat.end;
    if (isOnFlat || lowest === 0 || lowest === points.length - 1) return;
    // 取樣有間隔, 用相鄰三點的拋物線算出真正的最低點
    const [[, before], [middle, bottom], [, after]] = points.slice(lowest - 1, lowest + 2);
    const spacing = points[1][0] - points[0][0];
    const best = middle + (spacing * (before - after)) / (2 * (before - 2 * bottom + after));
    const x = horizontal(best);
    chart.append("circle").attr("class", "lowest").attr("cx", x).attr("cy", vertical(bottom)).attr("r", 7);
    chart.append("text").attr("x", Math.min(x, 330)).attr("y", 192).attr("text-anchor", "middle").attr("class", "lowest")
        .text(`最低點：${label} = ${Number(best.toFixed(3))}`);
}
