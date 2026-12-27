import { environment, estimates, MACHINES, run } from "./model.js";
import { percent } from "./machines.js";

const find = (id) => document.getElementById(id);

// 從遊戲開啟前導課時，直接回到原來的畫面，避免重新載入而遺失進度。
const dialog = window.frameElement?.closest("dialog");
if (dialog) {
    find("home").hidden = true;
    find("start").textContent = "我讀完了，回到練習 ›";
    find("start").onclick = (event) => {
        event.preventDefault();
        dialog.close();
    };
}

function setExample(selector, initial, show) {
    const buttons = document.querySelectorAll(selector);
    function select(button) {
        buttons.forEach((item) => item.setAttribute("aria-pressed", String(item === button)));
        show(button.dataset);
    }
    buttons.forEach((button) => button.addEventListener("click", () => select(button)));
    select(buttons[initial]);
}

setExample("[data-reward]", 0, ({ reward }) => {
    const wins = 2 + Number(reward);
    find("estimate").textContent = `第 5 次   Q(B) = ${wins} ÷ 5 = ${wins / 5}`;
    find("estimate-note").textContent = `B 台的估計中獎率從 50% ${wins === 2 ? "降到" : "升到"} ${percent(wins / 5)}。A 台和 C 台的估計值都沒變。`;
});

// 直接讀練習的紀錄。決策只能使用前一步的資料，拉完才更新這台的估計值。
const rounds = environment(15, false);
const frames = run(rounds, "epsilon", 0.2);
setExample("[data-step]", 1, ({ step }) => {
    const before = frames[step - 1];
    const after = frames[step];
    const values = estimates(before);
    const name = MACHINES[after.arm];
    const ticket = Math.floor(rounds[step - 1].exploreDraw * 100);
    find("before").replaceChildren(...MACHINES.map((machine, index) => {
        const row = document.createElement("tr");
        row.classList.toggle("chosen", index === after.arm);
        row.insertCell().textContent = machine;
        row.insertCell().textContent = `${before.wins[index]} ÷ ${before.counts[index]}`;
        row.insertCell().textContent = percent(values[index]);
        return row;
    }));
    const why = after.reason === "explore"
        ? `AI 決定探索，從三台中隨機抽到 ${name} 台。`
        : `AI 利用目前的紀錄，選了實測中獎率最高的 ${name} 台。`;
    find("choice").textContent = `第 ${step} 次抽到 ${ticket}。${why}這次${after.reward ? "中了" : "沒中"}，模型只更新 ${name} 台的估計值。`;
    const arm = after.arm;
    function calculation(frame) {
        const wins = frame.wins[arm];
        const count = frame.counts[arm];
        const sign = (wins * 1000) % count === 0 ? "=" : "≈";
        return `Q(${name}) = ${wins} ÷ ${count} ${sign} ${percent(estimates(frame)[arm])}`;
    }
    find("updated-value").textContent = `拉之前   ${calculation(before)}\n拉之後   ${calculation(after)}`;
});
