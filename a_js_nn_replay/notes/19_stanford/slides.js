const tabs = Array.from(document.querySelectorAll(".tabs a"));
const firstSlides = tabs.map((tab) => document.querySelector(tab.hash));   // 每個分頁連到那一段的第一張投影片
const DISTANCE = 120;   // 示例裡恐龍和仙人掌相距 120 像素
const SLOW_SPEED = 6;   // 示例的慢速：仙人掌每幀靠近 6 像素

// 第 2 張的四張連續畫面：最後一張的間距固定為 120 像素，往前每一張多 6 像素
const pictures = document.querySelectorAll(".film span");
pictures.forEach((picture, index) => {
    const gap = DISTANCE + (pictures.length - 1 - index) * SLOW_SPEED;
    picture.style.setProperty("--position", (29 + gap / 280 * 100) + "%");
});

// 第 3 張：慢速和快速各畫一排格子，一格代表一幀。例：120 ÷ 6 = 20 格，120 ÷ 12 = 10 格
for (const ticks of document.querySelectorAll(".ticks")) {
    ticks.replaceChildren(...Array.from({ length: Number(ticks.dataset.frames) }, () => document.createElement("i")));
}

// 使用原生錨點，捲動時只更新提示，讓讀者也能停在兩張投影片之間。
function markCurrent() {
    const anchor = innerHeight * .48;
    let active = firstSlides.findLastIndex(slide => slide.getBoundingClientRect().top <= anchor);
    if (scrollY + innerHeight >= document.documentElement.scrollHeight - 1) active = tabs.length - 1;
    tabs.forEach((tab, index) => {
        if (index === Math.max(0, active)) tab.setAttribute("aria-current", "step");
        else tab.removeAttribute("aria-current");
    });
}

window.addEventListener("scroll", markCurrent, { passive: true });
window.addEventListener("resize", markCurrent);
markCurrent();

// 報告人的姓名和學號放在 presenter.json，這個檔不進版本控制。沒有這個檔時，封面和結尾顯示破折號
fetch("presenter.json")
    .then((response) => (response.ok ? response.json() : {}))
    .catch(() => ({}))
    .then((person) => {
        for (const field of document.querySelectorAll("[data-presenter]")) {
            const value = person[field.dataset.presenter];
            if (!value) continue;
            field.querySelector("dd").textContent = value;
            field.hidden = false;
        }
    });
