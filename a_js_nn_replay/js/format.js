// 數字怎麼顯示, 統一在這裡

const HUGE_NUMBER = 10000;

/** 例: -2.176 → "−2.18" (用真正的負號, 比 "-" 好認) */
export function formatNumber(value, digits = 2) {
    // 訓練發散時數字會大到放不下, 改用科學記號, 例: 219876543 → "2.2e+8" (= 2.2 × 10 的 8 次方)
    if (Math.abs(value) >= HUGE_NUMBER) {
        return value.toExponential(1).replace(/^-/, "−");
    }
    const text = Math.abs(value).toFixed(digits);
    // 四捨五入後是 0 就不帶負號, 避免出現 "−0.00"
    return value < 0 && Number(text) !== 0 ? `−${text}` : text;
}

/** 圈圈和表格裡的數字, 位置只放得下 6 個字。例: 16.53 → "16.53", -163.2 → "−163", -22345 → "−2e+4" */
export function formatShort(value, digits = 2) {
    const size = Math.abs(value);
    if (size >= HUGE_NUMBER) {
        return value.toExponential(0).replace(/^-/, "−");
    }
    return formatNumber(value, size >= 100 ? 0 : digits);
}

/** 接在公式後面的答案, 例: "= 12.44"。剛好是 0 代表門關著, 寫 "= 0" 就好 */
export function formatAnswer(value) {
    return `= ${value === 0 ? "0" : formatNumber(value)}`;
}

/** 最多兩位小數, 尾巴的 0 不寫。例: 0.5 → "0.5", -3 → "−3" */
export function formatCompact(value) {
    return String(Number(value.toFixed(2))).replace("-", "−");
}

/** 例: 849 → "000,849" (固定六位數, 播放時數字不會左右跳) */
export function formatEpoch(epoch) {
    return epoch.toLocaleString("en-US", { minimumIntegerDigits: 6 });
}

/** 例: -0.58 → "× −0.58" */
export function formatMultiplier(weight) {
    return `× ${formatNumber(weight)}`;
}

/** neuron 的名字: 第一層 n1、n2…, 第二層 m1、m2…, 再多就往下排 */
export function neuronName(layerIndex, neuronIndex) {
    return `${"nmpqrs"[layerIndex]}${neuronIndex + 1}`;
}

/** 第一層的公式, 例: "relu(0.80x − 1.73)" */
export function formatFirstLayerNeuron({ weights: [weight], bias }) {
    return `relu(${formatNumber(weight)}x ${formatAddend(bias)})`;
}

/** 加權加總的公式, 例: "−0.58·n1 + 0.28·n2 + 1.00" */
export function formatWeightedSum({ weights, bias }, inputNames) {
    const terms = weights.map(
        (weight, index) => `${index === 0 ? formatNumber(weight) : formatAddend(weight)}·${inputNames[index]}`
    );
    return [...terms, formatAddend(bias)].join(" ");
}

/** 沒有學 weight 的加總, 不寫 weight, 例: "n1 + n2 − 0.08" */
export function formatPlainSum({ bias }, inputNames) {
    return `${inputNames.join(" + ")} ${formatAddend(bias)}`;
}

/** 顆數太多時的加總, 不逐顆寫, 例: "n1~n16 各乘 weight 加起來 + 0.05" */
export function formatManySum({ bias }, inputNames, hasFixedOutput) {
    const action = hasFixedOutput ? "加起來" : "各乘 weight 加起來";
    return `${inputNames[0]}~${inputNames.at(-1)} ${action} ${formatAddend(bias)}`;
}

/** 算式裡第二項以後的運算符號: 負數寫成減, 不寫 "+ −0.08" */
export function formatOperator(value) {
    return formatNumber(value).startsWith("−") ? "−" : "+";
}

/** 例: -0.08 → "− 0.08" */
function formatAddend(value) {
    return `${formatOperator(value)} ${formatNumber(Math.abs(value))}`;
}
