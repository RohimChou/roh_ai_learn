// 右圖的標題: Σ 這顆 neuron 的公式, 數字跟著 epoch 變
// 其他 neuron 各自的公式寫在左圖每張小圖上面, 見 network_view.js
import { formatWeightedSum, neuronName } from "../format.js";

export function createFormulaView(element) {
    return {
        render({ frame }) {
            const lastLayerIndex = frame.layers.length - 1;
            const inputNames = frame.output.weights.map((_, index) => neuronName(lastLayerIndex, index));
            element.textContent = `模型預測 ŷ = ${formatWeightedSum(frame.output, inputNames)}`;
        },
    };
}
