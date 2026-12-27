import { createPlayer } from "../player.js";
import { PULLS } from "./model.js";

// 兩題共用播放列。各題可在容器尾端保留自己的跳轉按鈕。
export function createPlayback(container, onStep) {
    container.insertAdjacentHTML("afterbegin", `
        <button id="play" class="primary">播放</button>
        <button id="next">下一步</button>
        <input type="range" id="timeline" min="0" max="${PULLS}" value="0" aria-label="時間軸" />
        <select id="speed" aria-label="播放速度">
            <option value="1">每秒 1 次</option>
            <option value="3" selected>每秒 3 次</option>
            <option value="10">每秒 10 次</option>
        </select>
    `);
    const play = container.querySelector("#play");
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
        if (step >= PULLS) player.pause();
        if (step <= PULLS) onStep(step, true);
    }

    timeline.oninput = () => {
        player.pause();
        onStep(timeline.valueAsNumber, false);
    };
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
        render(step, manual) {
            container.hidden = manual;
            timeline.value = step;
            next.disabled = step === PULLS;
            updateLabel();
        },
    };
}
