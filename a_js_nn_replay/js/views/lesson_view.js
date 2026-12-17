import { showPredictionLoss } from "./prediction_loss.js";
import * as d3 from "d3";
import { forward, learnOne, mapToParameters } from "../single_sample.js";

const format = (value) => String(Number(value.toFixed(6)));
const stages = ["算出兩顆神經元的輸出", "算出預測與損失", "從損失往回算", "把梯度傳給兩顆神經元",
    "看哪一道門擋住梯度", "算出輸入權重的梯度", "一起更新七個參數"];
const last = stages.length - 1;

export function createLesson(history, pauseReplay) {
    const replay = document.getElementById("app");
    const open = document.createElement("button");
    open.className = "lesson-open";
    open.textContent = "單筆學習 · Backpropagation";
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
        <header><button id="back">‹ 訓練重播</button><strong>07 倒 V　單筆學習</strong>
        <label>選一筆資料 <select id="example">${samples.map(({ x, y }, index) =>
            `<option value="${index}" ${x === 2 ? "selected" : ""}>x = ${x}，y = ${y}</option>`).join("")}</select></label>
        <button id="reset">重置初始值</button></header>
        <div class="lesson-grid">
            <figure>
                <nav><button id="previous">上一步</button><button id="next">下一步 ›</button>
                <button id="auto">自動播放</button><span id="count"></span></nav>
                <div id="steps"></div>
                <div class="lesson-scroll"><svg id="flow" viewBox="0 0 870 260" aria-label="兩條神經元路徑"></svg></div>
                <div id="explain" aria-live="polite"></div>
                <section id="prediction-loss" hidden></section>
                <p>整流線性單元（Rectified Linear Unit, ReLU）只讓正值通過。這題在輸入為 0 時也把梯度設為 0。</p>
                <div class="lesson-scroll"><table id="changes"></table></div>
            </figure>
            <figure>
                <strong>點選圖上的權重或表格中的參數，拖動滑桿觀察單筆損失（Loss）</strong>
                <header><select id="parameter" aria-label="選擇參數">${names.map(name =>
                    `<option>${name}</option>`).join("")}</select><input type="range" id="adjust" min="-3" max="3" step="0.005" aria-label="調整參數"><output id="value"></output></header>
                <div id="slope"></div><svg id="bowl" viewBox="0 0 400 190"></svg>
                <p>拖動時，其他參數維持更新前的值，步驟會回到起點。橘色虛線用目前的梯度畫出斜率（slope）。</p>
                <strong id="prediction"></strong><svg id="curve" viewBox="0 0 400 190"></svg>
                <small>虛線畫出正解，藍線畫出模型預測。更新後，灰線保留原本的預測。</small>
            </figure>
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
            `<button aria-current="${index === step}" title="${title}">${["Forward", "Forward", "Backward", "Backward", "Backward", "Backward", "Update"][index]} ${index + 1}</button>`).join("");
        find("steps").querySelectorAll("button").forEach((button, index) => button.onclick = () => seek(index));
        drawFlow(find("flow"), sample, current, result, step);
        explain(find("explain"), sample, parameters, before, result, step, stepSize, name);
        const experiment = find("prediction-loss");
        experiment.hidden = step !== 2;
        if (!experiment.hidden) {
            showPredictionLoss(experiment, sample.y, before, pause, format);
            const proceed = document.createElement("button");
            proceed.textContent = "第 4 步 · 把梯度傳回去 ›";
            proceed.onclick = () => {
                seek(3);
                lesson.scrollIntoView();
            };
            experiment.append(proceed);
        }
        const row = (label, content) => `<tr><th>${label}</th>${names.map(key =>
            `<td class="${key === name ? "chosen" : ""}">${content(key)}</td>`).join("")}</tr>`;
        find("changes").innerHTML = row("參數", key => `<button>${key}</button>`) +
            row("原值", key => format(parameters[key])) +
            row("梯度", key => step >= (["out1", "out2", "bias"].includes(key) ? 3 : 5) ? format(before.gradients[key]) : "·") +
            row("更新後", key => step === last ? format(current[key]) : "·");
        find("changes").querySelectorAll("button").forEach(button => button.onclick = () => {
            selected.value = button.textContent;
            render();
        });
        slider.value = parameters[name];
        find("value").textContent = "原值 " + format(parameters[name]);
        const gradient = result.gradients[name];
        const direction = gradient === 0 ? "保持不動" : gradient > 0 ? "減小" : "增大";
        find("slope").textContent = `${step === last ? "更新後，" : ""}${name}  = ${format(current[name])} 的梯度（gradient）為 ${format(gradient)}，下一步會讓 ${name} ${direction}。`;
        find("prediction").textContent = `當 x = ${sample.x}，模型預測 ${format(result.prediction)}，正解是 ${sample.y}。`;
        const lossAt = value => (forward({ ...current, [name]: value }, sample.x).prediction - sample.y) ** 2 / 2;
        plot(find("bowl"), lossAt, current[name], name, gradient);
        plot(find("curve"), x => forward(current, x).prediction, sample.x, "x", null,
            step === last ? x => forward(parameters, x).prediction : null);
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
    find("previous").onclick = () => seek(step - 1);
    find("next").onclick = () => seek(step + 1);
    find("example").onchange = () => seek(0);
    find("flow").onclick = (event) => {
        if (event.target.dataset.weight) {
            selected.value = event.target.dataset.weight;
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

function explain(element, { x, y }, weights, before, result, step, rate, name) {
    const { n1, n2, prediction, error, incoming, gradients } = before;
    const lines = [
        [`n1 = ReLU(ax + b) = ReLU(${weights.a} × ${x} + ${weights.b}) = ${format(n1)}`,
         `n2 = ReLU(cx + d) = ReLU(${weights.c} × ${x} + ${weights.d}) = ${format(n2)}`],
        [`ŷ = ${format(n1)} × ${weights.out1} + ${format(n2)} × ${weights.out2} + ${weights.bias} = ${format(prediction)}`,
         `L = ½(ŷ − y)² = ½ × (${format(prediction)} − (${y}))² = ${format(before.loss)}`,
         `預測值 ŷ 減去正解 y，得到誤差（error）${format(error)}。把誤差平方後，猜高或猜低一樣多，損失（loss）就一樣大。誤差大小加倍，損失會變成 4 倍。`,
         "為什麼要乘 ½？下一步對 ŷ 微分（differentiation）時，平方會帶出一個 2，剛好和 ½ 抵消，梯度（gradient）就等於誤差 ŷ − y。"],
        [`模型預測 ŷ = ${format(prediction)}，正解 y = ${y}，損失 L = ${format(before.loss)}。`,
         "光看損失的大小，能知道該把預測值調高還是調低嗎？先試著把 ŷ 往左右兩邊移動。"],
        [`把預測值的梯度乘上各自的輸入，就得到輸出權重的梯度。∂L/∂out1 = ${format(error)} × ${format(n1)} = ${format(gradients.out1)}，∂L/∂out2 = ${format(error)} × ${format(n2)} = ${format(gradients.out2)}，∂L/∂bias = ${format(error)}。`,
         `往回傳時則乘上權重。∂L/∂n1 = ${format(error)} × ${weights.out1} = ${format(incoming[0])}，∂L/∂n2 = ${format(error)} × ${weights.out2} = ${format(incoming[1])}。`],
        [n1, n2].map((value, index) =>
            `第 ${index + 1} 道門${value > 0 ? "放行" : "擋住"}梯度。∂L/∂z${index + 1} = ${format(incoming[index])} × ${Number(value > 0)} = ${format(index ? gradients.d : gradients.b)}。`),
        ["a", "c"].map((key, index) => {
            const bias = index ? "d" : "b";
            return `∂L/∂${key} = ${format(gradients[bias])} × ${x} = ${format(gradients[key])}，偏差（bias）的梯度 ∂L/∂${bias} = ${format(gradients[bias])}。`;
        }),
        [`學習率（learning rate）取 ${rate}。例如 ${name} 更新為 ${weights[name]} − ${rate} × (${format(gradients[name])}) = ${format(before.updated[name])}。`,
         `七個參數一起更新後，單筆損失從 ${format(before.loss)} 變成 ${format(result.loss)}。`],
    ];
    element.innerHTML = `<strong>${stages[step]}</strong><div>${lines[step].join("</div><div>")}</div>`;
}

function drawFlow(svg, sample, weights, result, step) {
    const backward = step >= 2 && step <= 5;
    const color = backward ? "var(--negative)" : "var(--positive)";
    const parts = [];
    function node(x, y, title, value, calculation = "", closed = false) {
        const width = calculation ? 140 : title === "x" ? 74 : 98;
        const height = calculation ? 84 : 58;
        parts.push(`<g transform="translate(${x},${y})">
            <rect x="${-width / 2}" y="${-height / 2}" width="${width}" height="${height}" rx="12"
                fill="var(--page)" stroke="${closed ? "var(--track)" : color}"/>
            <text y="${calculation ? -18 : -6}">${title}</text>
            ${calculation ? `<text y="5">${calculation}</text>` : ""}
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
    node(43, 130, "x", sample.x);
    node(686, 130, backward ? "∂L/∂ŷ" : "ŷ", step ? format(backward ? result.error : result.prediction) : "?");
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
}

// 兩張圖共用橫軸範圍。損失圖只改一個參數, 預測圖只改 x。
function plot(svg, evaluate, position, label, gradient, previous) {
    const lossChart = gradient !== null;
    const domain = d3.range(-120, 121).map(index => index / 40);
    const points = domain.map(value => [value, evaluate(value)]);
    const reference = lossChart ? [] : domain.map(value => [value, -Math.abs(value)]);
    const old = previous ? domain.map(value => [value, previous(value)]) : [];
    const values = [...points, ...reference, ...old].map(point => point[1]);
    const horizontal = d3.scaleLinear([-3, 3], [48, 366]);
    const vertical = d3.scaleLinear([Math.min(0, ...values), Math.max(0, ...values) || (lossChart ? 1 : 0)], [155, 14]).nice();
    const chart = d3.select(svg);
    chart.selectAll("*").remove();
    chart.append("g").attr("transform", "translate(0,155)").call(d3.axisBottom(horizontal).ticks(7));
    chart.append("g").attr("transform", "translate(48,0)").call(d3.axisLeft(vertical).ticks(4).tickSize(-318));
    chart.append("text").attr("x", 375).attr("y", 174).text(label);
    const line = d3.line().x(point => horizontal(point[0])).y(point => vertical(point[1]));
    function draw(data, color, dash) {
        chart.append("path").attr("d", line(data)).attr("stroke", color).attr("stroke-width", 2)
            .attr("fill", "none").attr("stroke-dasharray", dash);
    }
    draw(old, "var(--track)");
    draw(reference, "var(--ink)", "4 4");
    draw(points, "var(--positive)");
    const value = evaluate(position);
    if (lossChart) {
        const span = Math.min(0.85, vertical.domain()[1] / (4 * Math.abs(gradient)));
        const offsets = [Math.max(-span, -3 - position), Math.min(span, 3 - position)];
        draw(offsets.map(offset => [position + offset, value + gradient * offset]), "var(--negative)", "5 3");
    }
    if (lossChart) {
        chart.append("text").attr("x", 356).attr("y", 12).attr("text-anchor", "end").attr("class", "halo")
            .text("L = " + format(value));
    }
    chart.append("circle").attr("cx", horizontal(position)).attr("cy", vertical(value)).attr("r", 5).attr("fill", "var(--negative)");
}
