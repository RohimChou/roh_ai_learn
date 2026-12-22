// 上方控制列: 重來、播放、往前一格、目前 epoch 與誤差、step size、時間軸、速度、切換練習
import { formatEpoch, formatNumber } from "../format.js";

export function createControlsView(
    trainingHistory,
    { datasets, datasetName, backpropDataset },
    { onTogglePlay, onRestart, onStep, onSpeedChange, onSeek, onDatasetChange }
) {
    const find = (id) => document.getElementById(id);
    const playButton = find("play");
    const stepButton = find("step");
    const timeline = find("timeline");
    const speedSelect = find("speed");
    const datasetSelect = find("dataset");

    const lastFrameIndex = trainingHistory.frames.length - 1;
    timeline.max = lastFrameIndex;

    const { stepSize = null } = trainingHistory;
    find("step-size-control").hidden = stepSize === null;
    find("step-size").textContent = stepSize ?? "";

    // 目前這個練習不在清單裡 (例: 自己手寫的 JSON), 也要放進選單, 不然會顯示成別的練習
    const isListed = datasets.some((dataset) => dataset.name === datasetName);
    const options = isListed ? datasets : [{ name: datasetName, title: trainingHistory.title }, ...datasets];
    // 選單由訓練紀錄重新產生, 教學標記留在網頁端。
    datasetSelect.replaceChildren(...options.map(({ name, title }) => {
        const label = name === backpropDataset
            ? title.replace("07 倒 V", "07 倒 V【反向傳播教學 · Backpropagation】")
            : title;
        return new Option(label, name);
    }));
    datasetSelect.value = datasetName;
    // 按「上一頁」回來時, 瀏覽器會保留剛才選的選項, 要改回這一頁真正的練習
    window.addEventListener("pageshow", () => {
        datasetSelect.value = datasetName;
    });

    playButton.addEventListener("click", onTogglePlay);
    find("restart").addEventListener("click", onRestart);
    stepButton.addEventListener("click", onStep);
    timeline.addEventListener("input", () => onSeek(Number(timeline.value)));
    speedSelect.addEventListener("change", () => onSpeedChange(Number(speedSelect.value)));
    datasetSelect.addEventListener("change", () => onDatasetChange(datasetSelect.value));

    // 重新整理後瀏覽器會記住上次選的速度, 所以一開始就照選單的值設定
    onSpeedChange(Number(speedSelect.value));

    return {
        render({ frame, frameIndex, isPlaying }) {
            // 圖示由 CSS 依 .playing 切換; 按鈕上沒有字, 所以用 title 說明用途
            playButton.classList.toggle("playing", isPlaying);
            playButton.title = isPlaying ? "暫停" : "播放";
            playButton.ariaLabel = playButton.title;
            stepButton.disabled = frameIndex === lastFrameIndex;   // 已經是最後一格
            timeline.value = frameIndex;
            find("epoch").textContent = formatEpoch(frame.epoch);
            find("loss").textContent = formatNumber(frame.loss, 4);
            find("validation-loss").textContent = formatNumber(frame.validationLoss ?? 0, 4);
        },
    };
}
