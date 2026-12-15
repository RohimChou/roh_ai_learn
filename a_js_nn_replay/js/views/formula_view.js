// 右圖的標題: Σ 這顆 neuron 的公式, 數字跟著 epoch 變
// 其他 neuron 各自的公式寫在左圖每張小圖上面, 見 network_view.js
import { formatPlainSum, formatWeightedSum } from "../format.js";

export function createFormulaView(element, { columnNames, hasFixedOutput }) {
    const formatSum = hasFixedOutput ? formatPlainSum : formatWeightedSum;

    return {
        render({ frame }) {
            element.textContent = `模型預測 ŷ = ${formatSum(frame.output, columnNames.at(-1))}`;
        },
    };
}
