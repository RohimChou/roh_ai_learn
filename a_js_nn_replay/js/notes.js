// 網頁最下面的說明: 平常只顯示標題, 點開才看得到內容。整段訓練都不變, 所以只畫一次, 不算 view

/** notes = [{ title, body: [...] }], body 裡的文字畫成段落, { header, rows } 畫成表格, { code } 畫成程式碼 */
export function renderNotes(container, notes) {
    container.replaceChildren(...notes.map(createNote));
}

function createNote({ title, body }) {
    const details = document.createElement("details");
    const summary = document.createElement("summary");
    summary.textContent = title;
    details.append(summary, ...body.map(createBlock));

    // 說明在畫面最下面, 點開後自動捲下去, 才看得到內容
    details.addEventListener("toggle", () => {
        if (details.open) {
            details.scrollIntoView({ behavior: "smooth", block: "nearest" });
        }
    });
    return details;
}

function createBlock(block) {
    if (typeof block === "string") return createParagraph(block);
    return "code" in block ? createCode(block.code) : createTable(block);
}

function createCode(code) {
    const element = document.createElement("pre");
    element.textContent = code;
    return element;
}

function createParagraph(text) {
    const paragraph = document.createElement("p");
    paragraph.textContent = text;
    return paragraph;
}

function createTable({ header, rows }) {
    const table = document.createElement("table");
    addRow(table.createTHead(), header, "th");
    const tableBody = table.createTBody();
    rows.forEach((row) => addRow(tableBody, row, "td"));
    return table;
}

function addRow(section, texts, cellTag) {
    const row = section.insertRow();
    texts.forEach((text) => {
        const cell = document.createElement(cellTag);
        cell.textContent = text;
        row.append(cell);
    });
}
