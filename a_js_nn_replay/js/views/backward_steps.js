import { forward } from "../single_sample.js";

// 每次只改一個量, 對照它對下一個量的影響。試算不寫回訓練參數。
export function showBackwardStep(section, step, sample, weights, model, pause, format) {
    const { x, y } = sample;
    const { n1, n2, error, incoming, gradients, prediction } = model;
    const signed = value => (value > 0 ? "+" : "") + format(value);
    const factor = value => value < 0 ? `(${format(value)})` : format(value);
    const formula = (...lines) => `<div class="derivation">${lines.join("<br>")}</div>`;
    const paths = [
        { number: 1, input: "a", bias: "b", z: model.z1, output: n1, received: incoming[0] },
        { number: 2, input: "c", bias: "d", z: model.z2, output: n2, received: incoming[1] },
    ];

    // 標題和試算共用同一組前後值, 換輸入或調權重時方向也會跟著改變。
    function outputTrial(name) {
        const original = weights[name] ?? model[name];
        const changed = original + 0.01;
        const values = { ...weights, n1, n2, [name]: changed };
        const nextPrediction = values.n1 * values.out1 + values.n2 * values.out2 + values.bias;
        const difference = nextPrediction - prediction;
        return { original, changed, nextPrediction, difference, effect: effect(difference) };
    }

    function outputLayer() {
        const weightTrial = outputTrial("out1");
        const neuronTrial = outputTrial("n1");
        const biasTrial = outputTrial("bias");
        const secondTerm = n2 * weights.out2;
        return `
            <h3>① 分別把 out1 和 n1 增加 0.01，預測值 ŷ 會怎麼變？</h3>
            <p>先回到第 2 步。n1 和 n2 是兩顆神經元算出的輸出，out1 和 out2 是輸出權重（output weight）。模型把兩個乘積加起來，再加上偏差（bias）。</p>
            ${formula("ŷ = n1 × out1 + n2 × out2 + bias",
                `= ${format(n1)} × ${factor(weights.out1)} + ${format(n2)} × ${factor(weights.out2)} + ${factor(weights.bias)}`,
                `= ${format(prediction)}`)}
            <p>先按「out1 + 0.01」，再按「n1 + 0.01」。兩次都從原值開始，每次只改一個數。先看 ŷ 的變化量，等一下再看這個變化怎麼影響損失（loss）L。</p>
            <div class="experiment"></div>
            <h3>② 如果 out1 增加 0.01，為什麼 ŷ 會${weightTrial.effect}？</h3>
            <p>我們把 out1 從 ${format(weightTrial.original)} 調到 ${format(weightTrial.changed)}。n1 固定為 ${format(n1)}，第二個乘積和 bias 也都固定。</p>
            ${formula(`原本的 ŷ = ${format(n1)} × ${factor(weightTrial.original)} + ${factor(secondTerm)} + ${factor(weights.bias)} = ${format(prediction)}`,
                `新的 ŷ = ${format(n1)} × ${factor(weightTrial.changed)} + ${factor(secondTerm)} + ${factor(weights.bias)} = ${format(weightTrial.nextPrediction)}`,
                `ŷ 的變化量 = ${format(weightTrial.nextPrediction)} − ${factor(prediction)} = ${signed(weightTrial.difference)}`)}
            <p>為什麼會得到這個數？把第一個乘積展開，就能看到 out1 多出的 0.01 也會乘上 n1。</p>
            ${formula("n1 × (out1 + 0.01) = n1 × out1 + n1 × 0.01",
                `ŷ 的變化量 = ${format(n1)} × 0.01 = ${signed(weightTrial.difference)}`)}
            <p>用 ŷ 的變化量除以 out1 的變化量，就知道 out1 每增加 1，ŷ 會改變多少。這一段是直線，所以用 0.01 試算就能得到它的斜率（slope）。</p>
            ${formula(`∂ŷ/∂out1 = ${format(weightTrial.difference)} ÷ 0.01 = ${format(n1)}`)}
            <p><strong>那 out1 怎麼影響 L？</strong> 剛才算出 out1 對 ŷ 的影響是 ${format(n1)}。第 3 步算出 ŷ 對 L 的影響是 ${signed(error)}。用鏈式法則（chain rule）把這兩段斜率乘起來，就得到損失對 out1 的梯度（gradient）。</p>
            ${formula("∂L/∂out1 = (∂L/∂ŷ) × (∂ŷ/∂out1)",
                `= ${format(error)} × ${factor(n1)}`, `= ${signed(gradients.out1)}`)}
            <p>這個梯度告訴我們 L 對 out1 有多敏感。${gradients.out1 === 0 ? "梯度為 0，所以第 7 步會保留 out1 的原值。" :
                `如果 out1 增加 0.01，梯度估計 L 會改變 ${format(gradients.out1)} × 0.01 = ${signed(gradients.out1 * 0.01)}。實際上 L 從 ${format(model.loss)} 變成 ${format((weightTrial.nextPrediction - y) ** 2 / 2)}。第 3 步的損失曲線有弧度，所以切線只給出近似值。`}</p>
            <h3>③ 如果換成 n1 增加 0.01，為什麼 ŷ 會${neuronTrial.effect}？</h3>
            <p>先把 out1 還原成 ${format(weights.out1)}。這次假設 n1 能從 ${format(n1)} 變成 ${format(neuronTrial.changed)}。第 5 步才會檢查改動 z1 能不能讓 n1 跟著變。</p>
            ${formula(`原本的 ŷ = ${format(n1)} × ${factor(weights.out1)} + ${factor(secondTerm)} + ${factor(weights.bias)} = ${format(prediction)}`,
                `新的 ŷ = ${format(neuronTrial.changed)} × ${factor(weights.out1)} + ${factor(secondTerm)} + ${factor(weights.bias)} = ${format(neuronTrial.nextPrediction)}`,
                `ŷ 的變化量 = ${format(neuronTrial.nextPrediction)} − ${factor(prediction)} = ${signed(neuronTrial.difference)}`)}
            <p>這次多出來的 0.01 屬於 n1，所以它會乘上固定的 out1。${weights.out1 < 0 ? "因為 out1 是負數，n1 增加反而會讓 ŷ 減少。" : ""}</p>
            ${formula("(n1 + 0.01) × out1 = n1 × out1 + 0.01 × out1",
                `ŷ 的變化量 = 0.01 × ${factor(weights.out1)} = ${signed(neuronTrial.difference)}`,
                `∂ŷ/∂n1 = ${format(neuronTrial.difference)} ÷ 0.01 = ${format(weights.out1)}`)}
            <p>接著算 n1 對損失的影響。第 3 步的斜率仍然是 ${signed(error)}，這次要接上 n1 對 ŷ 的斜率 ${signed(weights.out1)}。</p>
            ${formula("∂L/∂n1 = (∂L/∂ŷ) × (∂ŷ/∂n1)",
                `= ${format(error)} × ${factor(weights.out1)}`, `= ${signed(incoming[0])}`)}
            <p class="chain-rule">在 <strong>n1 × out1</strong> 裡，改 out1 時，<strong>n1</strong> 決定 ŷ 會變多少。改 n1 時，<strong>out1</strong> 決定 ŷ 會變多少。<br>算損失的梯度時，我們再把各自的斜率乘上第 3 步算出的 ∂L/∂ŷ。</p>
            <h3>④ 分別把 out2 和 n2 增加 0.01，ŷ 會怎麼變？</h3>
            ${["out2", "n2"].map((name, index) => {
                const fixed = index ? "out2" : "n2";
                const multiplier = index ? weights.out2 : n2;
                const gradient = index ? incoming[1] : gradients.out2;
                const test = outputTrial(name);
                return `<p>固定 ${fixed} = ${format(multiplier)}。當 ${name} 增加 0.01，ŷ 會${test.effect}。</p>
                    ${formula(`ŷ 的變化量 = 0.01 × ${factor(multiplier)} = ${signed(test.difference)}`,
                        `∂ŷ/∂${name} = ${format(test.difference)} ÷ 0.01 = ${format(multiplier)}`,
                        `∂L/∂${name} = ${format(error)} × ${factor(multiplier)} = ${signed(gradient)}`)}`;
            }).join("")}
            ${n2 === 0 && weights.out2 !== 0 ? "<p>n2 現在是 0，所以無論 out2 怎麼改，乘積都還是 0。但如果能改變 n2，乘積就會跟著變。這兩個問題的答案可以不同。</p>" : ""}
            <h3>⑤ 為什麼 bias 增加 0.01，ŷ 也會增加 0.01？</h3>
            <p>模型直接把 bias 加進 ŷ。當兩個乘積都固定，bias 從 ${format(weights.bias)} 增加到 ${format(biasTrial.changed)}，ŷ 就從 ${format(prediction)} 增加到 ${format(biasTrial.nextPrediction)}。</p>
            ${formula("∂ŷ/∂bias = 0.01 ÷ 0.01 = 1",
                `∂L/∂bias = ${format(error)} × 1 = ${signed(gradients.bias)}`)}
            <p class="chain-rule"><strong>這五個梯度接下來用在哪裡？</strong><br>out1、out2 和 bias 是模型可以直接調整的參數。我們先把它們的梯度記在下表，第 7 步才更新。<br>n1 和 n2 是前一層算出的結果。第 5 步會帶著 ∂L/∂n1 = ${signed(incoming[0])} 和 ∂L/∂n2 = ${signed(incoming[1])}，繼續追查 z1 和 z2 怎麼影響損失。</p>`;
    }

    function effect(difference) {
        if (format(difference) === "0") return "保持不變";
        return (difference > 0 ? "增加 " : "減少 ") + format(Math.abs(difference));
    }

    function gateExample({ number, z, output, received, bias }) {
        const test = calculateTrial("z" + number);
        const change = test.next - output;
        const slope = Number(z > 0);
        const explanation = z === 0
            ? "從 0 向右走，輸出跟著增加。從 0 向左走，輸出卻維持在 0。兩邊的斜率不同，所以折點沒有唯一的斜率。這題的 Python 程式在折點選用 0 來算梯度。"
            : z < 0 && test.changed > 0
            ? "這次加 0.01 跨過了 0，所以輸出增加了。梯度只看起點附近。把步子縮小到仍在負數區時，輸出都維持在 0，所以起點的斜率是 0。"
            : z > 0
            ? "兩次輸入都是正數，ReLU 直接保留輸入。輸入多多少，輸出就多多少。"
            : "兩次輸入都沒有超過 0，ReLU 兩次都選了 0。雖然輸入增加了，輸出卻沒變。";
        return `
            <h3>${number === 1 ? "②" : "③"} z${number} 增加 0.01，為什麼 n${number} 會${effect(change)}？</h3>
            <p>只把 z${number} 從 ${format(z)} 調到 ${format(test.changed)}，另一顆神經元的輸出和所有參數都固定。</p>
            ${formula(`原本的 n${number} = max(0, ${format(z)}) = ${format(output)}`,
                `新的 n${number} = max(0, ${format(test.changed)}) = ${format(test.next)}`,
                `n${number} 的變化量 = ${format(test.next)} − ${format(output)} = ${signed(change)}`)}
            <p>${explanation}</p>
            ${formula(`這一小段的平均斜率 = ${format(change)} ÷ 0.01 = ${format(change / 0.01)}`,
                `程式在起點使用的斜率 ∂n${number}/∂z${number} = ${slope}`)}
            <p>第 4 步算出損失 L 對 n${number} 的梯度是 ${signed(received)}。現在要算的是損失對 <strong>z${number}</strong> 的梯度。用鏈式法則（chain rule）乘上剛才的斜率，就能把這兩段接起來。</p>
            ${formula(`∂L/∂z${number} = (∂L/∂n${number}) × (∂n${number}/∂z${number})`,
                `= ${format(received)} × ${slope}`, `= ${signed(gradients[bias])}`)}
            <p>${slope ? `乘 1 會保留原來的梯度 ${signed(received)}。圖上把這種情況畫成門打開。` :
                `乘 0 會讓傳給 z${number} 的梯度變成 0。圖上把這種情況畫成門關起來。`}</p>`;
    }

    function gates() {
        return `
            <h3>① 分別把 z1 和 z2 增加 0.01，n1 和 n2 都會增加嗎？</h3>
            <p>第 4 步讓你假設 n1 或 n2 可以直接增加 0.01，觀察預測值 ŷ 怎麼變。實際上，模型先算出 z，再由整流線性單元（Rectified Linear Unit, ReLU）從 0 和 z 中挑較大的值，當成輸出 n。</p>
            <p>先按「z1 + 0.01」，再按「z2 + 0.01」。比較兩次的 <strong>n 有沒有變</strong>，再看預測值和損失有沒有跟著變。</p>
            <div class="experiment"></div>
            ${paths.map(gateExample).join("")}
            <p class="chain-rule"><strong>n 的梯度</strong>回答「如果能改變 n，損失會怎麼變？」<br><strong>z 的梯度</strong>還要考慮「稍微改變 z，真的能改變 n 嗎？」<br>當 z 小於 0，微調 z 不會改變 n，所以即使損失對 n 的梯度不為 0，損失對 z 的梯度仍然是 0。</p>
            <p>我們算出 ∂L/∂z1 = ${signed(gradients.b)}、∂L/∂z2 = ${signed(gradients.d)}。下一步要回到 z1 = ax + b 和 z2 = cx + d，找出 a、b、c、d 各自對損失的影響。</p>`;
    }

    function inputExample({ number, input, bias, z }, key) {
        const test = calculateTrial(key);
        const isWeight = key === input;
        const multiplier = isWeight ? x : 1;
        const change = test.next - z;
        const fixed = isWeight ? bias : input;
        const expression = (weight, offset) => `${factor(weight)} × ${factor(x)} + ${factor(offset)}`;
        const original = expression(weights[input], weights[bias]);
        const updated = expression(isWeight ? test.changed : weights[input], isWeight ? weights[bias] : test.changed);
        const heading = number === 1 ? (isWeight ? "②" : "③") : (isWeight ? "④" : "⑤");
        return `
            <h3>${heading} ${key} 增加 0.01，為什麼 z${number} 會${effect(change)}？</h3>
            <p>把 ${key} 從 ${format(test.original)} 調到 ${format(test.changed)}。固定 x = ${x} 和 ${fixed} = ${format(weights[fixed])}，代回 z${number} = ${input}x + ${bias}。</p>
            ${formula(`原本的 z${number} = ${original} = ${format(z)}`,
                `新的 z${number} = ${updated} = ${format(test.next)}`,
                `z${number} 的變化量 = ${format(test.next)} − ${factor(z)} = ${signed(change)}`)}
            <p>${isWeight ? `多出來的 0.01 也會乘上 x，所以 z${number} 的變化量是 0.01 × ${factor(x)} = ${signed(change)}。` :
                `${input}x 完全沒變。因為 ${bias} 直接加在後面，所以 ${bias} 多 0.01，z${number} 也多 0.01。`}</p>
            ${formula(`∂z${number}/∂${key} = ${format(change)} ÷ 0.01 = ${multiplier}`)}
            <p>第 5 步算出損失對 z${number} 的梯度是 ${signed(gradients[bias])}。把它乘上剛才的斜率 ${multiplier}，就得到損失對 ${key} 的梯度。</p>
            ${formula(`∂L/∂${key} = (∂L/∂z${number}) × (∂z${number}/∂${key})`,
                `= ${format(gradients[bias])} × ${factor(multiplier)} = ${signed(gradients[key])}`)}`;
    }

    function inputLayer() {
        return `
            <h3>① 把 a 和 b 分別增加 0.01，z1 會改變多少？</h3>
            <p>先看熟悉的 z1 = ax + b。這一次 x 固定為 ${x}。先按「a + 0.01」，再按「b + 0.01」。比較 z1 的變化量，再用同樣的方法試 c 和 d。</p>
            <div class="experiment"></div>
            ${paths.map(path => inputExample(path, path.input) + inputExample(path, path.bias)).join("")}
            <p class="chain-rule"><strong>在 ax + b 裡，a 每增加 1，z1 的變化量就是 x。b 每增加 1，z1 就增加 1。</strong><br>${x === 0 ? "這筆資料的 x 是 0，所以 a 和 c 怎麼改都不會改變 z。" : x < 0 ? "這筆資料的 x 是負數，所以 a 增加時 z1 會減少，c 增加時 z2 也會減少。" : `這筆資料的 x 是 ${x}，所以 a 和 c 的變化量都會乘上 ${x}。`} 還要看第 5 步的門有沒有打開，才能知道這些變化會不會影響損失。</p>
            <h3>⑥ 從第 3 步開始，每一段斜率怎麼接起來？</h3>
            <p>我們從損失 L 一路往回算。每往回走一段，就乘上那一段的斜率。這就是第 3 步的鏈式法則（chain rule）。</p>
            ${paths.map(({ number, input, bias, z, received }) => `
                <h4>第 ${number} 條路從 z${number} = ${input}x + ${bias} 算出兩個梯度</h4>
                ${formula(`第 3 步算出 ∂L/∂ŷ = ${signed(error)}`,
                    `第 4 步乘上 out${number}，得到 ${format(error)} × ${factor(weights["out" + number])} = ${signed(received)}`,
                    `第 5 步乘上門的斜率，得到 ${format(received)} × ${Number(z > 0)} = ${signed(gradients[bias])}`,
                    `第 6 步算出 ∂L/∂${input} = ${format(gradients[bias])} × ${factor(x)} = ${signed(gradients[input])}`,
                    `第 6 步算出 ∂L/∂${bias} = ${format(gradients[bias])} × 1 = ${signed(gradients[bias])}`)}
                <p>${z <= 0 ? `第 5 步已經把梯度歸零，所以這筆資料不會改變 ${input} 和 ${bias}。` :
                    `第 7 步會讓 ${input} ${direction(gradients[input])}，讓 ${bias} ${direction(gradients[bias])}。`}</p>`).join("")}
            <p>加上第 4 步算出的 out1、out2 和 bias，七個梯度都算好了。到目前為止，模型還沒改動任何參數。</p>`;
    }

    function direction(gradient) {
        return gradient === 0 ? "保持原值" : gradient > 0 ? "變小" : "變大";
    }

    // 試改中間節點時, 只重算該節點之後的部分。
    function calculateTrial(name) {
        const original = weights[name] ?? model[name];
        const changed = original + 0.01;
        let nextPrediction;
        let affected = "ŷ";
        let previous = prediction;
        let next;
        if (step === 3) {
            nextPrediction = outputTrial(name).nextPrediction;
            next = nextPrediction;
        } else if (step === 4) {
            const number = name[1];
            affected = "n" + number;
            previous = model[affected];
            next = Math.max(0, changed);
            nextPrediction = prediction + (next - previous) * weights["out" + number];
        } else {
            const values = forward({ ...weights, [name]: changed }, x);
            affected = ["a", "b"].includes(name) ? "z1" : "z2";
            previous = model[affected];
            next = values[affected];
            nextPrediction = values.prediction;
        }
        return { original, changed, affected, previous, next, nextPrediction };
    }

    function trial(name) {
        const { original, changed, affected, previous, next, nextPrediction } = calculateTrial(name);
        const nextLoss = (nextPrediction - y) ** 2 / 2;
        const describe = (label, from, to) => format(from) === format(to)
            ? `${label} 維持在 ${format(from)}`
            : `${label} 從 ${format(from)} 變成 ${format(to)}`;
        const neuron = "n" + affected[1];
        return `<strong>把 ${name} 從 ${format(original)} 調到 ${format(changed)}。</strong><br>
            ${describe(affected, previous, next)}，變化量為 ${signed(next - previous)}。<br>
            ${step === 5 ? `${describe(neuron, model[neuron], Math.max(0, next))}。<br>` : ""}
            ${step === 3 ? "" : `${describe("模型預測 ŷ", prediction, nextPrediction)}。<br>`}
            ${describe("損失 L", model.loss, nextLoss)}。`;
    }

    const pages = {
        3: { render: outputLayer, names: ["out1", "n1", "out2", "n2", "bias"] },
        4: { render: gates, names: ["z1", "z2"] },
        5: { render: inputLayer, names: ["a", "b", "c", "d"] },
    };
    const page = pages[step];
    section.innerHTML = page.render();
    const experiment = section.querySelector(".experiment");
    experiment.innerHTML = `<nav>${page.names.map(name => `<button>${name} + 0.01</button>`).join("")}</nav>
        <div class="trial" aria-live="polite"></div>
        <p>每次試算都從原值開始。上方網路圖和後面的推導會保留原值。</p>`;
    const buttons = experiment.querySelectorAll("button");
    function select(name) {
        buttons.forEach((button, index) => button.setAttribute("aria-pressed", page.names[index] === name));
        experiment.querySelector(".trial").innerHTML = trial(name);
    }
    buttons.forEach((button, index) => {
        button.onclick = () => {
            pause();
            select(page.names[index]);
        };
    });
    select(page.names[0]);
}
