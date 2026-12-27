import { MACHINES, estimates } from "./model.js";

export const percent = (value) => value === null ? "—" : `${Number((100 * value).toFixed(1))}%`;

// 圖案只負責呈現結果，不參與抽獎。三格相同代表中獎。
const icons = [
    `<path d="M-10 5Q-5 -2 -2 -14Q8 -5 8 6" fill="none" stroke="#246548" stroke-width="2.5"/>
     <path d="M-3 -12Q-12 -17 -15 -8Q-6 -6 -3 -12" fill="#41aa69"/>
     <g fill="#f44951" stroke="#ae253e" stroke-width="1.5"><circle cx="-8" cy="7" r="7"/><circle cx="8" cy="7" r="7"/></g>
     <path d="M-12 6l2 -2M4 6l2 -2" stroke="white" stroke-width="2.6" stroke-linecap="round"/>`,
    `<path d="M0 -16L5 -6L16 -5L8 3L10 15L0 10L-10 15L-8 3L-16 -5L-5 -6Z" fill="#ffcb39" stroke="#ce7715" stroke-width="2" stroke-linejoin="round"/>
     <path d="M0 -11L-3 -3L-11 -2" stroke="#fff7ad" stroke-width="2.5" fill="none"/>`,
    `<path d="M-16 -5L-9 -13H9L16 -5L0 14Z" fill="#4cc1fb" stroke="#235db0" stroke-width="2"/>
     <path d="M-15 -5H15L0 13L-6 -5L0 -12L6 -5L0 13" fill="#3086ef" stroke="#b4edff" stroke-width="1.7"/>`,
];

function cabinet(name) {
    return `<svg class="cabinet" viewBox="0 0 224 166" aria-hidden="true">
        <defs>
            <linearGradient id="shell${name}" x2="0" y2="1">
                <stop stop-color="var(--light)"/><stop offset="1" stop-color="var(--paint)"/>
            </linearGradient>
            <linearGradient id="paper${name}" x2="0" y2="1">
                <stop stop-color="#cdcdd0"/><stop offset=".24" stop-color="#fffef6"/>
                <stop offset=".75" stop-color="#fffef6"/><stop offset="1" stop-color="#dedbd6"/>
            </linearGradient>
        </defs>
        <ellipse cx="106" cy="154" rx="94" ry="7" fill="var(--shade)" opacity=".13"/>
        <g stroke="var(--shade)" stroke-width="3" stroke-linejoin="round">
            <rect x="179" y="79" width="29" height="26" rx="6" fill="var(--paint)"/>
            <g class="lever">
                <path d="M204 91V54" stroke-width="7"/><path d="M204 91V54" stroke="#e4eaf0" stroke-width="3"/>
                <circle cx="204" cy="49" r="11" fill="var(--paint)"/><circle cx="201" cy="46" r="3" fill="white" stroke="none"/>
            </g>
            <rect x="22" y="21" width="166" height="128" rx="21" fill="url(#shell${name})"/>
            <path d="M26 44Q26 26 46 26H164Q183 26 183 44" stroke="white" opacity=".4" fill="none"/>
            <rect x="18" y="135" width="174" height="18" rx="7" fill="var(--paint)"/>
            <rect x="33" y="50" width="144" height="70" rx="12" fill="#233148"/>
            <circle cx="105" cy="28" r="22" fill="var(--shade)"/>
        </g>
        <text x="105" y="37" fill="white" font-size="26" font-weight="800" text-anchor="middle">${name}</text>
        ${[44, 59, 74, 136, 151, 166].map((x) => `<circle cx="${x}" cy="37" r="3.6" fill="#fff6bc"/>`).join("")}
        ${[61, 105, 149].map((x) => `<rect x="${x - 21}" y="56" width="42" height="58" rx="5" fill="url(#paper${name})"/>
            <g transform="translate(${x},85)"><g class="reel"></g></g>`).join("")}
        <rect x="79" y="125" width="52" height="5" rx="2.5" fill="var(--shade)"/>
    </svg>`;
}

export function createMachines(container, onPull) {
    const cards = MACHINES.map((name, index) => {
        const card = document.createElement("article");
        card.className = "machine";
        card.innerHTML = `<button class="pull" aria-label="拉 ${name} 台">${cabinet(name)}<span>拉 ${name} 台</span></button>
            <div class="rate"></div><div class="counts"></div>
            <div class="meter"><div></div></div><div class="truth"></div>`;
        const button = card.querySelector("button");
        button.addEventListener("click", () => onPull(index));
        container.append(card);
        return { card, button, reels: card.querySelectorAll(".reel") };
    });

    return function render({ frame, step, manual, end, reveal, rates, animate }) {
        const values = estimates(frame);
        cards.forEach(({ card, button, reels }, index) => {
            const selected = frame.arm === index;
            const won = selected && frame.reward;
            button.disabled = !manual || end;
            card.classList.toggle("selected", selected);
            card.classList.toggle("won", Boolean(won));
            const label = manual && !end ? `拉 ${MACHINES[index]} 台` : `${MACHINES[index]} 台`;
            button.querySelector("span").textContent = selected
                ? `${label} · ${won ? "中獎 +1" : "沒中 +0"}` : label;
            reels.forEach((reel, slot) => {
                const icon = won ? index : (slot + index + (selected ? step + 1 : 0)) % 3;
                if (reel.dataset.icon !== String(icon)) {
                    reel.innerHTML = icons[icon];
                    reel.dataset.icon = icon;
                }
            });
            if (selected && animate && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
                card.querySelector(".lever").animate({ transform: ["none", "translateY(20px)", "none"] }, 220);
                reels.forEach((reel, slot) => reel.animate(
                    { transform: ["translateY(-9px)", "translateY(6px)", "none"], opacity: [0.2, 1] }, 160 + slot * 35
                ));
            }
            card.querySelector(".rate").textContent = `${frame.fixedValues ? "估計" : "實測"} ${percent(values[index])}`;
            card.querySelector(".counts").textContent = `拉 ${frame.counts[index]} 次・中 ${frame.wins[index]} 次`;
            card.querySelector(".meter div").style.width = percent(values[index] ?? 0);
            card.querySelector(".truth").textContent = reveal ? `真實機率 ${percent(rates[index])}` : "";
        });
    };
}
