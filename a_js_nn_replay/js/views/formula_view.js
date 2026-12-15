// 右圖的標題: Σ 這顆 neuron 的公式, 數字跟著 epoch 變
// 其他 neuron 各自的公式寫在左圖每張小圖上面, 見 network_view.js
import { formatManySum, formatPlainSum, formatWeightedSum } from "../format.js";
import { MAX_DETAILED_NEURONS } from "../scales.js";

export function createFormulaView(element, { columnNames, hasFixedOutput, isProbability }) {
    const names = columnNames.at(-1);

    function describeSum(output) {
        if (names.length > MAX_DETAILED_NEURONS) return formatManySum(output, names, hasFixedOutput);
        return hasFixedOutput ? formatPlainSum(output, names) : formatWeightedSum(output, names);
    }

    return {
        render({ frame }) {
            const sum = describeSum(frame.output);
            element.textContent = isProbability ? `模型預測的機率 ŷ = sigmoid(${sum})` : `模型預測 ŷ = ${sum}`;
        },
    };
}
