// 筆記清單頁: 把 notes/index.json 的每一篇畫成一張卡片
const container = document.getElementById("note-cards");

try {
    const notes = await (await fetch("index.json")).json();
    container.replaceChildren(...notes.map(({ file, lesson, title, summary }) => {
        const card = document.createElement("a");
        card.className = "card";
        card.href = file;
        for (const [tag, text] of [["span", `第 ${lesson} 題`], ["h3", title], ["p", summary]]) {
            const element = document.createElement(tag);
            element.textContent = text;
            card.append(element);
        }
        card.firstChild.className = "use";
        return card;
    }));
} catch (error) {
    console.error(error);
    container.textContent = `載入失敗：${error.message}`;
}
