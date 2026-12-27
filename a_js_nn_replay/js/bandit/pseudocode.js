import { highlight } from "./highlight.js";
import { environment, estimates, MACHINES, run } from "./model.js";
import { percent } from "./machines.js";

// 使用與前導課相同的場次，保留每一步的輸入及結果，不受上方的互動實驗影響。
const rounds = environment(15, false);
const frames = run(rounds, "epsilon", 0.2);
const buttons = document.querySelectorAll("#pseudocode [data-pull]");
const code = document.getElementById("learning-code");
const list = (values) => `[${values.join(", ")}]`;

function renderExample(step) {
    const before = frames[step - 1];
    const after = frames[step];
    const { arm, reward, wins, counts } = after;
    const name = MACHINES[arm];
    const explore = after.reason === "explore";
    const ticket = Math.floor(rounds[step - 1].exploreDraw * 100);
    const choice = explore ? "為了探索，隨機抽到" : "根據已有紀錄，選了實測中獎率最高的";
    const outcome = reward ? "中獎" : "沒中";
    const updated = percent(estimates(after)[arm]);
    buttons.forEach((button) => button.setAttribute("aria-pressed", Number(button.dataset.pull) === step));
    const change = reward ? `從 ${percent(estimates(before)[arm])} 升到 ${updated}` : `維持在 ${updated}`;
    document.getElementById("step-reason").textContent =
        `第 ${step} 次，AI ${choice} ${name} 台。這次${outcome}，${name} 台的實測中獎率${change}。`;

    code.replaceChildren();
    function add(source, note = "", active = false) {
        const row = document.createElement("span");
        row.className = active ? "code-line active" : "code-line";
        if (source) row.append(highlight(source));
        if (note) {
            const comment = document.createElement("span");
            comment.className = "comment";
            comment.textContent = `// ${note}`;
            row.append(comment);
        }
        code.append(row, "\n");
    }

    add("", "原始碼：js/bandit/model.js:42–76 estimates(), leaders(), pull(), choose(), run()");
    add("record Stats(int[] counts, int[] wins) {}", "Stats 把每台的拉動次數和中獎次數放在一起。");
    add("Stats learnOnce(Stats previous,", `第 ${step} 次選台前，previous 保存上一次的紀錄。`);
    add("                int epsilonPercent, int ticket) {", `探索門檻是 20，這次抽到 ${ticket}。`);
    add("    int[] counts = previous.counts().clone();", `程式複製拉動次數 ${list(before.counts)}，保留舊紀錄。`);
    add("    int[] wins = previous.wins().clone();", `程式複製中獎次數 ${list(before.wins)}。`);
    add("    double[] q = new double[3];", "q 會存放三台的行動價值。");
    add("    for (int i = 0; i < 3; i++) {", "程式依序計算 A、B、C 三台的實測中獎率。");
    add("        q[i] = (double) wins[i] / counts[i];", `先轉成浮點數再除，三台依序得到 ${list(estimates(before).map(percent))}。`);
    add("    }");
    add("    int arm;", "arm 會記住選中機台的索引。");
    add("    if (ticket < epsilonPercent) {", `AI 抽到 ${ticket}，${explore ? "低於" : "達到或超過"}探索門檻 20。`);
    add("        arm = randomIndex(3);", explore ? `AI 探索時抽到 ${arm}，也就是 ${name} 台。` : "AI 這次跳過探索。", explore);
    add("    } else {");
    add("        arm = pickHighest(q);", explore ? "AI 這次不按中獎率選台。" : `AI 選了索引 ${arm} 的 ${name} 台。同分時會抽籤。`, !explore);
    add("    }");
    add("    int reward = pullMachine(arm);", `${name} 台${outcome}，環境回傳 ${reward} 分。`);
    add("    counts[arm] += 1;", `${name} 台拉了 ${before.counts[arm]} + 1 = ${counts[arm]} 次。`, true);
    add("    wins[arm] += reward;", `${name} 台中了 ${before.wins[arm]} + ${reward} = ${wins[arm]} 次。`, true);
    add("    return new Stats(counts, wins);", `下次會用 ${wins[arm]} ÷ ${counts[arm]} 算出 ${name} 台的 Q 值為 ${updated}。`);
    add("}");
    add(`int[] counts = {${before.counts.join(", ")}};`, "各台的拉動次數包含之前沒中獎的次數。");
    add(`int[] wins = {${before.wins.join(", ")}};`, "各台的中獎次數只計算之前中獎的次數。");
    add("Stats previous = new Stats(counts, wins);", `程式準備好第 ${step - 1} 次結束時的紀錄。`);
    add(`Stats result = learnOnce(previous, 20, ${ticket});`, `程式模擬第 ${step} 次選台並更新紀錄。`);
    add("", `→ 程式回傳 Stats(counts=${list(counts)}, wins=${list(wins)})。`);
}

buttons.forEach((button) => button.addEventListener("click", () => renderExample(Number(button.dataset.pull))));
renderExample(17);
