// 兩張圖下面的算式: 滑鼠指著的那筆資料, predict 是怎麼加出來的
//
//    n1     n2     bias     ŷ            y     ŷ − y     ← 上排: 這個數字從哪來
//   4.44 + 0.00 − 0.08  =  4.36         4.50   −0.14      ← 下排: 純數學
//
// 顆數太多時一行放不下, 改成兩堆: 幾顆往上推、幾顆往下拉
//
// 猜機率的練習多兩步: 加總的結果 z 過 sigmoid 才是 ŷ, 最後再寫這一筆的誤差
//   x × 1.44   bias       z               ŷ            y     ŷ − y    誤差 −ln(0.74)
//     5.76  −  4.70   =  1.06  sigmoid → 0.74         1.00   −0.26      0.30   ← 例: 讀 4 小時, 如果有及格
import { contributions, outputSum } from "../model.js";
import { formatMultiplier, formatNumber, formatOperator } from "../format.js";
import { MAX_DETAILED_NEURONS } from "../scales.js";
import { signClass } from "../sign_color.js";

export function createReadoutView(element, { columnNames, hasFixedOutput, isProbability, probabilityDigits, predict }) {
    /** 例: "n1 × −0.50", 讓人知道值有被 output weight 乘過; 沒學 output weight 的就只寫 "n1" */
    function describeSource(frame, index) {
        const name = columnNames.at(-1)[index];
        return hasFixedOutput ? name : `${name} ${formatMultiplier(frame.output.weights[index])}`;
    }

    /** 每顆的貢獻, 一顆一項; 顆數太多就合併成兩項 */
    function neuronAddends(frame, values) {
        if (values.length <= MAX_DETAILED_NEURONS) {
            return values.map((value, index) => ({ label: describeSource(frame, index), value }));
        }
        const total = (group) => group.reduce((sum, value) => sum + value, 0);
        const upward = values.filter((value) => value > 0);
        const downward = values.filter((value) => value < 0);
        return [
            { label: `${upward.length} 顆往上推`, value: total(upward) },
            { label: `${downward.length} 顆往下拉`, value: total(downward) },
        ];
    }

    /** cross entropy: 先看模型給「真正的結果」多少機率, 越低罰越重。例: 答案是 0、ŷ = 0.9 → −ln(0.1) = 2.30 */
    function createPenaltyTerm(predicted, answer) {
        const probabilityOfTruth = answer === 1 ? predicted : 1 - predicted;
        const penalty = -Math.log(Math.max(probabilityOfTruth, 1e-15));
        return createTerm(`誤差 −ln(${formatNumber(probabilityOfTruth, probabilityDigits)})`, formatNumber(penalty, probabilityDigits), "answer");
    }

    return {
        render({ frame, sample }) {
            if (sample === null) {
                element.replaceChildren(createSpan("hint", "把滑鼠移到圖或表格上，看那一筆資料是怎麼加出來的"));
                return;
            }

            const predicted = predict(frame, sample.inputs);
            const difference = predicted - sample.y;
            const addends = [
                ...neuronAddends(frame, contributions(frame, sample.inputs)),
                { label: "bias", value: frame.output.bias },
            ];

            element.replaceChildren(
                ...addends.flatMap(createAddend),
                createSpan("operator", "="),
                ...(isProbability
                    ? [createTerm("z", formatNumber(outputSum(frame, sample.inputs)), ""), createSpan("operator", "→ sigmoid →")]
                    : []),
                createTerm("ŷ", formatNumber(predicted, probabilityDigits), "result"),
                createTerm("y", formatNumber(sample.y), "answer"),
                createTerm("ŷ − y", formatNumber(difference, probabilityDigits), shownSignClass(difference, probabilityDigits)),
                ...(isProbability ? [createPenaltyTerm(predicted, sample.y)] : [])
            );
        },
    };
}

/** 一個加數 = 運算符號 + 數字。負數寫成 "− 0.08", 不寫 "+ −0.08"; 第一項前面沒有運算符號 */
function createAddend({ label, value }, index) {
    if (index === 0) {
        return [createTerm(label, formatNumber(value), shownSignClass(value))];
    }
    return [
        createSpan("operator", formatOperator(value)),
        createTerm(label, formatNumber(Math.abs(value)), shownSignClass(value)),
    ];
}

/** 顏色跟著「畫面上看到的數字」走: -0.002 顯示成 0.00, 就用 0 的灰色 */
function shownSignClass(value, digits = 2) {
    return signClass(Number(value.toFixed(digits)));
}

/** 上下兩排的一格: 上面是來源, 下面是數字 */
function createTerm(label, number, className) {
    const term = document.createElement("div");
    term.className = `term ${className}`;
    term.append(createSpan("label", label), createSpan("number", number));
    return term;
}

function createSpan(className, text) {
    const span = document.createElement("span");
    span.className = className;
    span.textContent = text;
    return span;
}
