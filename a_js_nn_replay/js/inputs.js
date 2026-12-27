// 模型的輸入, 以及圖上的橫軸代表什麼。練習有三種:
//
//   一個 x                  例: 碗            橫軸是 x        送進模型的是 [x]
//   一個 x, 先算成幾次方     例: 3x² + 2x + 1  橫軸是 x        送進模型的是 [x², x]
//   好幾個輸入              例: 2a + 3b + 4   橫軸是第幾筆     送進模型的是 [a, b]
import { neuronName } from "./format.js";
import { outputSum, sigmoid } from "./model.js";

const POWER_MARKS = { 1: "", 2: "²", 3: "³" };
const CURVE_STEPS = 100;   // 曲線切成幾段直線來畫, 夠細就看不出來

/** 幫訓練紀錄補上畫面要用的東西, 各個 view 就不用自己判斷是哪一種練習 */
export function addInputInfo(history) {
    const { inputs: inputNames = ["x"], powers = [1], samples, frames, outputFunction } = history;
    const isOneByOne = inputNames.length > 1;   // 一筆一條, 不是連續的線
    const hasHidden = frames[0].layers.length > 0;
    const isProbability = outputFunction === "sigmoid";   // ŷ 是機率, 答案只有 0 和 1

    const inputsAt = (position) =>
        isOneByOne ? samples[position - 1].x : powers.map((power) => position ** power);

    return {
        ...history,
        samples: samples.map((sample, index) => {
            const position = isOneByOne ? index + 1 : sample.x;
            return {
                ...sample,
                position,   // 在橫軸上的位置
                inputs: inputsAt(position),   // 送進模型的數字
                rawInputs: [sample.x].flat(),   // 還沒算成幾次方的輸入, 顯示在表格和左邊的圈圈
            };
        }),
        inputNames,
        inputsAt,
        isOneByOne,
        hasHidden,
        isProbability,
        // 兩個二元輸入最多有四種組合，小圖能逐筆標出輸入和數值。
        showBarLabels: isProbability && inputNames.length === 2 && samples.length <= 4 &&
            samples.every(({ x }) => x.every((value) => value === 0 || value === 1)),
        // 平面圖用百分比顯示到小數兩位，表格與算式也要能區分 99.59% 和 100%。
        probabilityDigits: isProbability && inputNames.length === 2 ? 4 : 2,
        lossName: isProbability ? "Cross entropy" : "MSE",
        /** 整個模型的輸出 ŷ */
        predict: (frame, inputs) => (isProbability ? sigmoid(outputSum(frame, inputs)) : outputSum(frame, inputs)),
        // 左圖每張小圖的名字, 一欄一個 list。沒有 hidden 的練習只有一欄, 就是送進模型的輸入
        columnNames: hasHidden
            ? frames[0].layers.map((layer, layerIndex) => layer.map((_, index) => neuronName(layerIndex, index)))
            : [isOneByOne ? inputNames : powers.map((power) => `x${POWER_MARKS[power] ?? `^${power}`}`)],
        // 沒有學 output weight 的練習 (整段訓練都是 1), 畫面上就不寫 "× 1"
        hasFixedOutput: frames.every((frame) => frame.output.weights.every((weight) => weight === 1)),
        /** 沒有 hidden 時, 畫小圖和 ŷ 要用到的橫軸位置 */
        plainPositions([min, max]) {
            if (isOneByOne) return samples.map((_, index) => index + 1);
            if (!isProbability && powers.every((power) => power === 1)) return [min, max];   // 直線只要頭尾兩點
            return Array.from({ length: CURVE_STEPS + 1 }, (_, step) => min + ((max - min) * step) / CURVE_STEPS);
        },
    };
}
