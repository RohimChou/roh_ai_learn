// 圖的大小、座標範圍與滑鼠位置的共用工具
import * as d3 from "d3";
import { breakpointsByLayer, layerOutputs } from "./model.js";

const STAGE_HEIGHT = 528;
const TALL_STAGE_HEIGHT = 860;   // 一層超過 4 顆時, 左圖用滿一個畫面高
const STAGE_WIDTH = 1440;   // 左右兩張加起來

/** 一層超過這個顆數, 左圖就拉高 (見 isTallStage), 右圖標題和算式也改用精簡寫法, 不然太長 */
export const MAX_DETAILED_NEURONS = 4;

/** 左圖要不要拉高。拉高時, 算式和誤差圖會移到右圖下面, 見 style.css 的 .tall-stage */
export function isTallStage(columnNames) {
    return columnNames.some((names) => names.length > MAX_DETAILED_NEURONS);
}

/** 左右兩張圖的大小。一層時各佔一半; 層數越多, 左邊的網路圖越寬 */
export function stageSizes(columnNames) {
    const layerCount = columnNames.length;
    const networkWidth = layerCount === 1 ? STAGE_WIDTH / 2 : 880 + (layerCount - 2) * 330;
    return {
        network: { width: networkWidth, height: isTallStage(columnNames) ? TALL_STAGE_HEIGHT : STAGE_HEIGHT },
        output: { width: Math.max(STAGE_WIDTH - networkWidth, 480), height: STAGE_HEIGHT },
    };
}

/** 橫軸範圍: 訓練資料的範圍, 兩邊各多留一點 */
export function xDomainOf(trainingHistory) {
    const [min, max] = d3.extent(trainingHistory.samples, (sample) => sample.position);
    const padding = (max - min) * 0.05;
    return [min - padding, max + padding];
}

/** 畫線要用到的橫軸位置, 左圖一欄一份。有 ReLU 的是折線, 只需要折點; 沒有 hidden 的形狀不會變 */
export function positionsByColumn(trainingHistory, frame, xDomain) {
    // 多輸入的小圖按資料順序畫長條，沒有單一 x 能拿來算折點。
    if (trainingHistory.isOneByOne) {
        return trainingHistory.columnNames.map(() => trainingHistory.plainPositions(xDomain));
    }
    return trainingHistory.hasHidden ? breakpointsByLayer(frame, xDomain) : [trainingHistory.plainPositions(xDomain)];
}

/** 把 [[橫軸位置, 高度], ...] 變成 path。平常連成一條線; 橫軸是「第幾筆」時, 兩筆中間沒有東西, 改畫一筆一條 */
export function linePath({ isOneByOne }, points, xScale, yScale) {
    if (isOneByOne) {
        return points.map(([position, y]) => `M${xScale(position)},${yScale(0)}V${yScale(y)}`).join("");
    }
    return d3.line(([position]) => xScale(position), ([, y]) => yScale(y))(points);
}

/** 整段訓練裡, 左圖每一欄輸出過的 [最小值, 最大值], 一定包含 0。折線的最大最小值一定在折點或兩端 */
export function outputRangeByColumn(trainingHistory) {
    const { frames, columnNames, inputsAt } = trainingHistory;
    const xDomain = xDomainOf(trainingHistory);
    const outputs = frames.flatMap((frame) =>
        positionsByColumn(trainingHistory, frame, xDomain)
            .at(-1)
            .map((position) => layerOutputs(frame, inputsAt(position)))
    );
    return columnNames.map((_, columnIndex) => d3.extent([0, ...outputs.flatMap((output) => output[columnIndex])]));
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
            d3.max(layerOutputs(frame, sample.inputs), (outputs, layerIndex) =>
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
    return d3.leastIndex(samples, (left, right) => Math.abs(left.position - x) - Math.abs(right.position - x));
}
