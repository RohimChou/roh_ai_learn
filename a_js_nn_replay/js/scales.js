// 圖的大小、座標範圍與滑鼠位置的共用工具
import * as d3 from "d3";
import { breakpointsByLayer, layerOutputs } from "./model.js";

const STAGE_HEIGHT = 528;
const STAGE_WIDTH = 1440;   // 左右兩張加起來

/** 左右兩張圖的大小。一層時各佔一半; 層數越多, 左邊的網路圖越寬 */
export function stageSizes(layerCount) {
    const networkWidth = layerCount === 1 ? STAGE_WIDTH / 2 : 880 + (layerCount - 2) * 330;
    return {
        network: { width: networkWidth, height: STAGE_HEIGHT },
        output: { width: Math.max(STAGE_WIDTH - networkWidth, 480), height: STAGE_HEIGHT },
    };
}

/** x 軸範圍: 訓練資料的範圍, 兩邊各多留一點 */
export function xDomainOf(trainingHistory) {
    const [min, max] = d3.extent(trainingHistory.samples, (sample) => sample.x);
    const padding = (max - min) * 0.05;
    return [min - padding, max + padding];
}

/** 整段訓練裡, 每一層的 neuron 輸出過的最大值, 一層一個數字。折線的最大值一定在折點或兩端 */
export function maxOutputByLayer(trainingHistory) {
    const xDomain = xDomainOf(trainingHistory);
    const maxInFrame = trainingHistory.frames.map((frame) => {
        const outputs = breakpointsByLayer(frame, xDomain).at(-1).map((x) => layerOutputs(frame, x));
        return frame.layers.map((_, layerIndex) => d3.max(outputs, (output) => d3.max(output[layerIndex])));
    });
    return trainingHistory.frames[0].layers.map((_, layerIndex) => d3.max(maxInFrame, (maxes) => maxes[layerIndex]));
}

/** 整段訓練裡最大的 weight (不管正負, 包含 output weight) */
export function maxWeight({ frames }) {
    return d3.max(frames, (frame) =>
        d3.max([...frame.layers.flat(), frame.output], (neuron) => d3.max(neuron.weights, Math.abs))
    );
}

/** 整段訓練裡, 一顆 neuron 送給下一層的最大值 = 自己的輸出 × 那條線的 weight (不管正負) */
export function maxContribution({ frames, samples }) {
    return d3.max(frames, (frame) => {
        const receivers = [...frame.layers.slice(1), [frame.output]];
        return d3.max(samples, (sample) =>
            d3.max(layerOutputs(frame, sample.x), (outputs, layerIndex) =>
                d3.max(receivers[layerIndex], (receiver) =>
                    d3.max(outputs, (output, index) => Math.abs(output * receiver.weights[index]))
                )
            )
        );
    });
}

/** 滑鼠移到圖上時, 找出離它最近的那筆訓練資料是第幾筆 */
export function nearestSampleIndex(event, element, xScale, samples) {
    const x = xScale.invert(d3.pointer(event, element)[0]);
    return d3.leastIndex(samples, (left, right) => Math.abs(left.x - x) - Math.abs(right.x - x));
}
