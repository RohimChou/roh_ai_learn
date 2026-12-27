import { environment, MACHINES, PULLS, run, STRATEGIES } from "./model.js";
import { percent } from "./machines.js";

const actions = {
    first: "首次試拉", exploit: "按紀錄選了", explore: "探索抽到",
    random: "隨機抽到", fixed: "固定選了", manual: "你選了",
};
const strategies = Object.keys(STRATEGIES);
const seriesNames = { ...STRATEGIES, manual: "你", demo: "固定選台" };

// 用同一個假設說明探索率。隨機抽選仍有三分之一的機會抽到第一名。
function explainEpsilon(container, epsilon) {
    const rule = container.querySelector("#epsilon-rule");
    const example = container.querySelector("#epsilon-example");
    if (epsilon === 0) {
        rule.textContent = "探索率 ε 是 0%，所以每次都照貪婪策略選台。";
        example.textContent = "兩種策略的選法完全相同。本場也共用抽籤結果，所以橘線和綠線會一路重疊。";
        return;
    }
    rule.textContent = epsilon === 1
        ? "探索率 ε 是 100%，所以從第 4 次起，每次都從三台中隨機抽一台。"
        : `每次有 ${percent(1 - epsilon)} 的機會照貪婪策略選台，有 ${percent(epsilon)} 的機會從全部三台中隨機抽一台。這個隨機抽選的機率就是探索率 ε。`;
    example.textContent = `假設兩種策略都認為 B 台單獨領先，貪婪策略一定選 B。ε 貪婪策略即使探索，也有 1/3 的機會抽到 B。所以它選到 A 或 C 的總機率是 ${percent(epsilon)} × 2/3，約為 ${percent(epsilon * 2 / 3)}。`;
}

// 每一場都重新學習。各策略共用該場的抽獎結果，跨場才換亂數。
function averageScores(epsilon, swap) {
    const totals = Object.fromEntries(strategies.map((key) => [key, Array(PULLS + 1).fill(0)]));
    for (let seed = 1; seed <= 100; seed++) {
        const rounds = environment(seed, swap);
        for (const strategy of strategies) {
            run(rounds, strategy, epsilon).forEach(({ score }, index) => {
                totals[strategy][index] += score;
            });
        }
    }
    return Object.entries(totals).map(([key, scores]) => [key, scores.map((total) => total / 100)]);
}

// 只比較已經拉完相同次數的參賽者。展示局另外抽獎，不列入排名。
function describeRace(series, limit, mean, swap) {
    if (!limit) return "大家都從 0 分開始。拉第一台後，這裡會顯示誰領先。";
    const contestants = series.filter(([name, values]) => name !== "demo" && values.length === limit + 1);
    const best = Math.max(...contestants.map(([, values]) => values[limit]));
    const winners = contestants.filter(([, values]) => values[limit] === best).map(([name]) => seriesNames[name]);
    const subject = winners.length === contestants.length ? "大家" : winners.join("、");
    const result = winners.length === contestants.length ? "打成平手" : winners.length > 1 ? "並列第一" : "排名第一";
    let summary = `拉了 ${limit} 次後，${subject}以${mean ? "平均 " : " "}${best} 分${result}。`;
    const player = contestants.find(([name]) => name === "manual");
    if (player && player[1][limit] < best) {
        const score = player[1][limit];
        const rank = 1 + contestants.filter(([, values]) => values[limit] > score).length;
        const tied = contestants.some(([name, values]) => name !== "manual" && values[limit] === score);
        summary += `你中了 ${score} 次，${tied ? "並列" : "排"}第 ${rank} 名，落後 ${best - score} 分。`;
    }
    // 說明整條線消失的原因，不能只看最後的分數是否相同。
    const greedy = series.find(([name]) => name === "greedy")[1];
    const epsilon = series.find(([name]) => name === "epsilon")[1];
    if (limit >= 2 && greedy.every((score, index) => score === epsilon[index])) {
        summary += "貪婪和 ε 貪婪每一步都同分，橘線和綠線完全重疊。";
    }
    if (limit === PULLS && swap) {
        summary += "交換後的 50 次，" + contestants.map(([name, values]) =>
            `${seriesNames[name]}${mean ? "平均" : ""}得 ${Number((values[100] - values[50]).toFixed(2))} 分`
        ).join("，") + "。";
    }
    if (limit === PULLS && !mean) summary += "單場結果會受運氣影響，可以再看 100 場平均。";
    return summary;
}

function explainScope(mode, scope, step, manualScore) {
    if (scope === "mean") return "三種策略各玩 100 場，每場都從零開始學習。每條線顯示同一次數下的平均累計得分，這裡只比較三種策略。";
    const shared = "同一次選到同一台，就會得到相同結果。";
    if (mode === "manual") {
        if (scope === "full" && step < PULLS) {
            return `三種策略都拉完 100 次。你目前拉了 ${step} 次，中了 ${manualScore} 次，紫線只畫到你的進度。排名先比較三種策略的總分。`;
        }
        return "你每拉一次，隨機、貪婪和 ε 貪婪三種策略也各自選一台拉一次。紫線代表你，另外三條線代表三種策略。" + shared;
    }
    if (mode === "demo") return "三種策略比累計得分。紫線顯示固定選台的展示局，它使用另一批抽獎結果，不列入排名。";
    return "三種策略各自選台，每條線代表一種策略。上方只播放你選的策略，這裡會同時比較三種策略。" + shared;
}

// 前幾次先放大座標範圍。兩軸各自使用整數刻度，方便讀出每次多得的 1 分。
function axis(maximum) {
    const spacing = [1, 2, 5, 10, 20].find((value) => value * 6 >= maximum);
    const end = Math.max(4, Math.ceil(maximum / spacing) * spacing);
    return { end, ticks: Array.from({ length: end / spacing + 1 }, (_, i) => i * spacing) };
}

export function createChart(container) {
    const plot = container.querySelector("#plot");
    const scores = container.querySelector("#scores");
    const label = container.querySelector("#pull-label");
    let averageKey;
    let averages;
    let inspect;
    let current = 0;
    let lastWidth;
    let lastState;
    new ResizeObserver(() => {
        if (lastState && lastWidth !== plot.clientWidth) render(lastState);
    }).observe(plot);

    plot.addEventListener("keydown", (event) => {
        const targets = { ArrowLeft: current - 1, ArrowRight: current + 1, Home: 0, End: PULLS };
        if (!Object.hasOwn(targets, event.key)) return;
        event.preventDefault();
        inspect(targets[event.key]);
    });

    return render;

    function render(state) {
        lastState = state;
        lastWidth = plot.clientWidth;
        const { scope, mode, step, training, manual, demo, epsilon, swap } = state;
        const mean = scope === "mean";
        const limit = scope === "now" ? step : PULLS;
        const key = `${epsilon}-${swap}`;
        if (mean && averageKey !== key) {
            averageKey = key;
            averages = averageScores(epsilon, swap);
        }
        const histories = { ...training, manual, demo };
        const names = mode === "learn" ? strategies : [...strategies, mode];
        const series = mean ? averages : names.map((name) =>
            [name, histories[name].slice(0, limit + 1).map((frame) => frame.score)]
        );

        container.querySelector("#race-title").textContent = mean ? "策略比賽 · 哪種策略平均得分最高？"
            : mode === "manual" ? "策略比賽 · 你和三種策略誰中得多？" : "策略比賽 · 哪種策略中得多？";
        container.querySelector("#chart-info").textContent = explainScope(mode, scope, step, manual.at(-1).score);
        container.querySelector("#summary").textContent = describeRace(series, limit, mean, swap);
        explainEpsilon(container, epsilon);
        container.querySelector("#chart-guide").textContent = mean
            ? "橫軸表示每場拉了幾次，縱軸表示平均累計得分。線越陡，代表這段期間中獎的場次越多。"
            : "橫軸表示拉了幾次，縱軸表示累計中了幾次。中獎時線往上走 1 分，沒中時線就走平。同一次累計分數相同，線就會重疊。";
        scores.innerHTML = series.map(([name]) =>
            `<div class="${name}"><i></i>${seriesNames[name]} <b></b><small></small></div>`
        ).join("");
        const cards = [...scores.children];

        const width = Math.max(290, plot.clientWidth);
        const horizontal = axis(limit);
        const vertical = axis(Math.max(...series.map(([, values]) => values.at(-1))));
        const x = (index) => 34 + (width - 54) * index / horizontal.end;
        const y = (score) => 206 - score * 170 / vertical.end;
        const svg = [`<svg viewBox="0 0 ${width} 258" aria-hidden="true">
            <text x="4" y="17">${mean ? "平均累計得分" : "累計得分"}（分）</text>
            <text x="${width / 2}" y="251" text-anchor="middle">拉動次數（次）</text>`];
        for (const tick of vertical.ticks) {
            svg.push(`<path d="M34 ${y(tick)}H${width - 20}" stroke="var(--line)"/>
                <text x="24" y="${y(tick) + 4}" text-anchor="end">${tick}</text>`);
        }
        for (const tick of horizontal.ticks) {
            svg.push(`<text x="${x(tick)}" y="226" text-anchor="middle">${tick}</text>`);
        }
        if (swap && limit >= 51) {
            const edge = x(50) > width - 105;
            svg.push(`<path d="M${x(50)} 24V206" stroke="currentColor" stroke-dasharray="4 4"/>
                <text x="${x(50) + (edge ? -4 : 4)}" y="17" text-anchor="${edge ? "end" : "start"}">第 51 次交換</text>`);
        }
        for (const [name, values] of series) {
            const path = values.map((score, index) => `${index ? "L" : "M"}${x(index)} ${y(score)}`).join("");
            const dash = name === "epsilon" ? 'stroke-dasharray="8 4"' : "";
            svg.push(`<g class="${name}"><path d="${path}" ${dash} fill="none" stroke="var(--color)" stroke-width="3"
                stroke-linejoin="round"/><circle cx="${x(values.length - 1)}" cy="${y(values.at(-1))}" r="4" fill="var(--color)"/></g>`);
        }
        plot.innerHTML = svg.join("") + '<path class="cursor" stroke="currentColor" stroke-dasharray="3 4"/></svg>';
        plot.setAttribute("aria-valuemax", limit);
        const cursor = plot.querySelector(".cursor");

        // 查閱圖表只改動圖例，保留上方的遊戲進度。
        inspect = (index) => {
            current = Math.max(0, Math.min(limit, index));
            cursor.setAttribute("d", `M${x(current)} 32V206`);
            label.textContent = current ? `第 ${current} 次拉完後` : "開始前";
            series.forEach(([name, values], position) => {
                const card = cards[position];
                const score = values[current];
                card.querySelector("b").textContent = score === undefined ? "—" : `${score} 分`;
                let detail;
                if (score === undefined) {
                    detail = "你還沒拉到這一次。";
                } else if (!current) {
                    detail = "還沒選台。";
                } else if (mean) {
                    detail = `這次有 ${Math.round((score - values[current - 1]) * 100)} 場中獎。`;
                } else {
                    const { arm, reward, reason } = histories[name][current];
                    detail = `${actions[reason]} ${MACHINES[arm]} 台，${reward ? "中獎 +1" : "沒中 +0"}`;
                }
                card.querySelector("small").textContent = detail;
            });
            plot.setAttribute("aria-valuenow", current);
            plot.setAttribute("aria-valuetext", [label.textContent, ...cards.map((card) => card.textContent)].join("，"));
        };
        const inspectPointer = (event) => {
            const bounds = plot.getBoundingClientRect();
            const position = (event.clientX - bounds.left) * width / bounds.width;
            inspect(Math.round((position - x(0)) / (x(1) - x(0))));
        };
        plot.onpointermove = inspectPointer;
        plot.onpointerdown = inspectPointer;
        plot.onpointerleave = (event) => {
            if (event.pointerType === "mouse") inspect(limit);
        };
        inspect(limit);
    }
}
