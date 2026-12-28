const tabs = Array.from(document.querySelectorAll(".tabs a"));
const firstSlides = tabs.map((tab) => document.querySelector(tab.hash));   // 每個分頁連到那一段的第一張投影片
const speeds = document.querySelectorAll('input[name="speed"]');

function showSpeed() {
    const speed = Number(document.querySelector('input[name="speed"]:checked').value);
    const distance = 120;
    const frames = distance / speed;
    document.getElementById("velocity").textContent = speed;
    document.getElementById("frames").textContent = frames;
    document.getElementById("ticks").replaceChildren(
        ...Array.from({ length: frames }, () => document.createElement("i"))
    );

    // 跟上一張用同一次接近。最後一幀的間距固定為 120 像素，向前推回三幀。
    document.getElementById("feature-speed").textContent = speed;
    const pictures = document.querySelectorAll(".film span");
    pictures.forEach((picture, index) => {
        const gap = distance + (pictures.length - 1 - index) * speed;
        picture.style.setProperty("--position", (29 + gap / 280 * 100) + "%");
    });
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

for (const input of speeds) input.addEventListener("change", showSpeed);
window.addEventListener("scroll", markCurrent, { passive: true });
window.addEventListener("resize", markCurrent);
window.addEventListener("pageshow", showSpeed);
showSpeed();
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
