import { createPlayer } from "../player.js";
import { PULLS } from "./model.js";

// 強化學習共用播放列。各題可在容器尾端保留自己的跳轉按鈕。
export function createPlayback(container, onStep, total = PULLS) {
    container.insertAdjacentHTML("afterbegin", `
        <button id="play" class="primary">播放</button>
        <button id="previous" disabled>前一步</button>
        <button id="next">下一步</button>
        <input type="range" id="timeline" min="0" max="${total}" value="0" aria-label="時間軸" />
        <select id="speed" aria-label="播放速度">
            <option value="1">每秒 1 次</option>
            <option value="3" selected>每秒 3 次</option>
            <option value="10">每秒 10 次</option>
        </select>
    `);
    const play = container.querySelector("#play");
    const previous = container.querySelector("#previous");
    const next = container.querySelector("#next");
    const timeline = container.querySelector("#timeline");
    const speed = container.querySelector("#speed");
    let playing = false;

    function updateLabel() {
        play.textContent = playing ? "暫停" : next.disabled ? "重播" : "播放";
    }

    const player = createPlayer({
        onTick: advance,
        onPlayingChange(value) {
            playing = value;
            updateLabel();
        },
    });
    player.setSpeed(Number(speed.value));
    speed.onchange = () => player.setSpeed(Number(speed.value));

    function advance() {
        const step = timeline.valueAsNumber + 1;
        if (step >= total) player.pause();
        if (step <= total) onStep(step, true);
    }

    // 倒退和拖曳都停在指定步驟，不重播前進時的動作。
    function seek(step) {
        player.pause();
        onStep(step, false);
    }

    timeline.oninput = () => seek(timeline.valueAsNumber);
    previous.onclick = () => seek(timeline.valueAsNumber - 1);
    next.onclick = () => {
        player.pause();
        advance();
    };
    play.onclick = () => {
        if (playing) return player.pause();
        if (next.disabled) timeline.value = 0;
        advance();
        if (!next.disabled) player.play();
    };

    return {
        pause: player.pause,
        // 筆記會在同一分頁開啟。按上一頁時，只接續這筆瀏覽紀錄的進度。
        rememberProgress(readProgress) {
            window.addEventListener("pagehide", () => {
                player.pause();
                const progress = { ...readProgress(), speed: speed.value };
                history.replaceState({ ...history.state, progress }, "");
            });
            if (performance.getEntriesByType("navigation")[0]?.type !== "back_forward") return;
            const saved = history.state?.progress;
            if (saved) {
                speed.value = saved.speed;
                player.setSpeed(Number(speed.value));
            }
            return saved;
        },
        render(step, limit = total) {
            total = limit;
            timeline.max = total;
            timeline.value = step;
            previous.disabled = step === 0;
            next.disabled = step === total;
            updateLabel();
        },
    };
}
