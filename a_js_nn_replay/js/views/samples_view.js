// 左圖上方的表格: 每個輸入一列 (通常只有 x)、一列 y (真實答案)、一列 ŷ (唸 y hat, 模型預測的 y)
// 滑鼠指到哪一欄, 那一欄就反白, 所有圖也切到那一筆
import { formatCompact, formatShort } from "../format.js";

const DENSE_COLUMNS = 10;   // 超過這個欄數就算擠, 預測值只留一位小數才放得下
// 全部的欄位加起來超過表格寬度, 就改成左右捲動, 欄位寬一點、小數也能留兩位
const TABLE_WIDTH = 650;
const CHARACTER_WIDTH = 6.5;
const COLUMN_PADDING = 4;

export function createSamplesView(element, trainingHistory, { onHover, onLeave }) {
    const { samples, inputNames, isProbability, predict } = trainingHistory;
    const longestText = Math.max(
        ...samples.flatMap(({ rawInputs, y }) => [...rawInputs, y].map((value) => formatCompact(value).length))
    );
    const isScrolling = samples.length * (longestText * CHARACTER_WIDTH + COLUMN_PADDING) > TABLE_WIDTH;
    const isDense = samples.length > DENSE_COLUMNS && !isScrolling;

    const predictDigits = isProbability ? trainingHistory.probabilityDigits : (isDense ? 1 : 2);

    const table = document.createElement("table");
    table.className = "samples";
    table.classList.toggle("dense", isDense);
    table.classList.toggle("scrolling", isScrolling);
    table.style.setProperty("--columns", samples.length);   // 給 CSS 算表格寬度

    // 輸入和答案整段訓練都不變, 先填好; 預測值每個 epoch 都不同, 在 render 裡填
    const inputRows = inputNames.map((name, index) =>
        addRow(name, "輸入", (sample) => formatCompact(sample.rawInputs[index]))
    );
    table.rows[table.rows.length - 1].className = "last-input";   // 輸入和答案之間畫一條分隔線
    const yCells = addRow("y", "真實答案", (sample) => formatCompact(sample.y));
    const predictCells = addRow("ŷ", "模型預測的 y", () => "");
    element.replaceChildren(table);
    if (trainingHistory.showBarLabels) {
        element.classList.add("with-bar-guide");
        const guide = document.createElement("div");
        guide.className = "bar-guide";
        const heading = document.createElement("strong");
        heading.textContent = `表格有 ${samples.length} 筆資料，每張小圖就有 ${samples.length} 根長條（bar）。`;
        const meaning = trainingHistory.hasHidden
            ? "每張小圖代表一顆神經元（neuron）。長條高度表示它對這筆資料的輸出，輸出為 0 時只顯示數字。"
            : "每張小圖代表一個輸入。長條高度表示這筆資料的輸入值，值為 0 時只顯示數字。";
        guide.append(heading, meaning, `長條下方的 (${inputNames.join(", ")}) 依序對應表格各欄。`);
        element.append(guide);
    }

    // 離開整張表才清掉, 在欄位之間移動時畫面才不會閃
    table.addEventListener("pointerleave", onLeave);

    /** description: 滑鼠停在符號上時顯示的說明 */
    function addRow(symbol, description, textOf) {
        const row = table.insertRow();
        const header = document.createElement("th");
        header.scope = "row";
        header.textContent = symbol;
        header.title = description;
        row.append(header);

        return samples.map((sample, sampleIndex) => {
            const cell = row.insertCell();
            cell.textContent = textOf(sample);
            cell.addEventListener("pointerenter", () => onHover({ sampleIndex, neuron: null }));
            return cell;
        });
    }

    /** 滑鼠指著圖時, 那一欄可能捲到看不見的地方, 把它捲到中間。看得到就不動, 不然指著表格時會一直跑 */
    function scrollToColumn(sampleIndex) {
        const cell = yCells[sampleIndex];
        const isHidden =
            cell.offsetLeft + cell.offsetWidth <= element.scrollLeft ||
            cell.offsetLeft >= element.scrollLeft + element.clientWidth;
        if (isHidden) {
            element.scrollLeft = cell.offsetLeft - element.clientWidth / 2;
        }
    }

    return {
        render({ frame, hoveredSampleIndex }) {
            if (isScrolling && hoveredSampleIndex !== null) scrollToColumn(hoveredSampleIndex);
            predictCells.forEach((cell, index) => {
                cell.textContent = formatShort(predict(frame, samples[index].inputs), predictDigits);
            });
            [...inputRows, yCells, predictCells].forEach((cells) =>
                cells.forEach((cell, index) => cell.classList.toggle("active", index === hoveredSampleIndex))
            );
        },
    };
}
