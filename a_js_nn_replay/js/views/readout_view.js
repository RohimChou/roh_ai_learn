// 兩張圖下面的算式: 滑鼠指著的那筆資料, predict 是怎麼加出來的
//
//    n1     n2     bias     ŷ            y     ŷ − y     ← 上排: 這個數字從哪來
//   4.44 + 0.00 − 0.08  =  4.36         4.50   −0.14      ← 下排: 純數學
import { contributions, predict } from "../model.js";
import { formatMultiplier, formatNumber, formatOperator } from "../format.js";
import { signClass } from "../sign_color.js";

export function createReadoutView(element, { columnNames, hasFixedOutput }) {
    /** 例: "n1 × −0.50", 讓人知道值有被 output weight 乘過; 沒學 output weight 的就只寫 "n1" */
    function describeSource(frame, index) {
        const name = columnNames.at(-1)[index];
        return hasFixedOutput ? name : `${name} ${formatMultiplier(frame.output.weights[index])}`;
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
                ...contributions(frame, sample.inputs).map((value, index) => ({ label: describeSource(frame, index), value })),
                { label: "bias", value: frame.output.bias },
            ];

            element.replaceChildren(
                ...addends.flatMap(createAddend),
                createSpan("operator", "="),
                createTerm("ŷ", formatNumber(predicted), "result"),
                createTerm("y", formatNumber(sample.y), "answer"),
                createTerm("ŷ − y", formatNumber(difference), shownSignClass(difference))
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
function shownSignClass(value) {
    return signClass(Number(value.toFixed(2)));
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
