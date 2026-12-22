// 進入點: 讀資料 → 建立畫面 → 把「狀態」和「畫面」接起來
//
// 資料流只有一個方向:
//   使用者操作 → update() 改 state → 每個 view 用新的 state 重畫
// view 之間不互相呼叫, 要加新圖就多寫一個 view、放進 views 陣列
import { renderNotes } from "./notes.js";
import { createPlayer } from "./player.js";
import { isTallStage, stageSizes } from "./scales.js";
import { loadDatasets, loadTrainingHistory } from "./training_history.js";
import { createControlsView } from "./views/controls_view.js";
import { createFormulaView } from "./views/formula_view.js";
import { createLegendView } from "./views/legend_view.js";
import { createLossView } from "./views/loss_view.js";
import { createNetworkView } from "./views/network_view.js";
import { createOutputView } from "./views/output_view.js";
import { createReadoutView } from "./views/readout_view.js";
import { createSamplesView } from "./views/samples_view.js";

const BACKPROP_DATASET = "abs_down";
const DEFAULT_DATASET = "solve2x";   // 學習順序的第一題
const find = (id) => document.getElementById(id);

async function start() {
    // 網址加 ?data=xxx 就讀 data/xxx.json
    const datasetName = new URLSearchParams(location.search).get("data") ?? DEFAULT_DATASET;
    const [trainingHistory, datasets] = await Promise.all([loadTrainingHistory(datasetName), loadDatasets()]);
    const lastFrameIndex = trainingHistory.frames.length - 1;

    // 畫面上會變的東西全部在這裡
    const state = {
        frameIndex: 0,
        isPlaying: false,
        hoveredSampleIndex: null,   // 滑鼠指著第幾筆訓練資料
        focusedNeuron: null,   // 滑鼠指著哪一顆 neuron { layerIndex, neuronIndex }
    };

    const player = createPlayer({
        onTick() {
            if (state.frameIndex >= lastFrameIndex) {
                player.pause();
                return;
            }
            update({ frameIndex: state.frameIndex + 1 });
        },
        onPlayingChange: (isPlaying) => update({ isPlaying }),
    });

    function seek(frameIndex) {
        player.pause();
        update({ frameIndex });
    }

    function togglePlay() {
        if (state.isPlaying) {
            player.pause();
            return;
        }
        // 已經播完的話, 從頭再播
        if (state.frameIndex === lastFrameIndex) {
            update({ frameIndex: 0 });
        }
        player.play();
    }

    const hoverHandlers = {
        onHover: ({ sampleIndex, neuron }) => update({ hoveredSampleIndex: sampleIndex, focusedNeuron: neuron }),
        onLeave: () => update({ hoveredSampleIndex: null, focusedNeuron: null }),
    };

    document.title = trainingHistory.title;   // 瀏覽器分頁的名稱
    find("takeaway").textContent = trainingHistory.takeaway ?? "";   // 這題的重點, 整段訓練都不變; 沒寫就留白
    renderNotes(find("notes"), trainingHistory.notes ?? []);

    // 沒有 hidden 的練習就沒有 relu, 圖例不用解釋門和死掉
    find("app").classList.toggle("no-relu", !trainingHistory.hasHidden);

    // 誤差的名字: MSE 或 Cross entropy
    document.querySelectorAll(".loss-name").forEach((element) => {
        element.textContent = trainingHistory.lossName;
    });

    // 沒有驗證資料的練習, 把相關的數字和圖例藏起來
    find("app").classList.toggle("no-validation", !trainingHistory.validation?.length);

    // 要先顯示出來再畫圖
    find("status").hidden = true;
    find("app").hidden = false;

    // 左右兩張圖的寬度比例: 層數越多, 左邊越寬
    const sizes = stageSizes(trainingHistory.columnNames);
    find("app").classList.toggle("tall-stage", isTallStage(trainingHistory.columnNames));
    find("app").style.setProperty("--stage-columns", `${sizes.network.width}fr ${sizes.output.width}fr`);

    const views = [
        createControlsView(
            trainingHistory,
            { datasets, datasetName, backpropDataset: BACKPROP_DATASET },
            {
                onTogglePlay: togglePlay,
                onRestart: () => seek(0),
                onStep: () => seek(Math.min(state.frameIndex + 1, lastFrameIndex)),
                onSpeedChange: player.setSpeed,
                onSeek: seek,
                // 換練習 = 換網址重新載入, 不用在原地拆掉舊圖, 瀏覽器的上一頁也能用
                onDatasetChange: (name) => location.assign(`?data=${encodeURIComponent(name)}`),
            }
        ),
        createSamplesView(find("samples"), trainingHistory, hoverHandlers),
        createNetworkView(find("network"), trainingHistory, hoverHandlers),
        createFormulaView(find("formula"), trainingHistory),
        createOutputView(find("output"), trainingHistory, hoverHandlers),
        createReadoutView(find("readout"), trainingHistory),
        createLossView(find("loss-chart"), find("best-epoch"), trainingHistory, { onSeek: seek }),
        createLegendView(find("thickness-legend"), trainingHistory),
    ];

    function update(changes) {
        Object.assign(state, changes);
        const { frameIndex, hoveredSampleIndex } = state;
        // 順便把 index 換成實際資料, view 就不用自己查
        const viewState = {
            ...state,
            frame: trainingHistory.frames[frameIndex],
            sample: hoveredSampleIndex === null ? null : trainingHistory.samples[hoveredSampleIndex],
        };
        views.forEach((view) => view.render(viewState));
    }

    update({});

    if (datasetName === BACKPROP_DATASET) {
        const { createLesson } = await import("./views/lesson_view.js");
        createLesson(trainingHistory, player.pause);
    }
}

start().catch((error) => {
    console.error(error);
    find("app").hidden = true;
    find("status").hidden = false;
    find("status").textContent = `載入失敗：${error.message}`;
});
