import { forward } from "../single_sample.js";

// 第 1、2 步與第 7 步用同一組前向公式, 讓讀者直接對照更新前後。
function equations(weights, model, sample, format) {
    const factor = value => value < 0 ? `(${format(value)})` : format(value);
    const sum = value => (value < 0 ? "− " : "+ ") + format(Math.abs(value));
    const neuron = (number, input, bias) => `
        <div class="derivation">z${number} = ${input}x + ${bias}<br>
        = ${format(weights[input])} × ${factor(sample.x)} ${sum(weights[bias])}<br>
        = ${format(model["z" + number])}<br>
        n${number} = max(0, ${format(model["z" + number])}) = ${format(model["n" + number])}</div>`;
    const prediction = `<div class="derivation">ŷ = n1 × out1 + n2 × out2 + bias<br>
        = ${format(model.n1)} × ${factor(weights.out1)} + ${format(model.n2)} × ${factor(weights.out2)} ${sum(weights.bias)}<br>
        = ${format(model.n1 * weights.out1)} ${sum(model.n2 * weights.out2)} ${sum(weights.bias)}<br>
        = ${format(model.prediction)}</div>`;
    const loss = `<div class="derivation">e = ŷ − y = ${format(model.prediction)} − ${factor(sample.y)} = ${format(model.error)}<br>
        L = ½e² = ½ × ${factor(model.error)}² = ${format(model.loss)}</div>`;
    return { first: neuron(1, "a", "b"), second: neuron(2, "c", "d"), prediction, loss };
}

export function showForward(section, step, sample, initial, weights, model, format) {
    const math = equations(weights, model, sample, format);
    const modified = Object.keys(initial).filter(key => initial[key] !== weights[key]);
    if (step === 0) {
        section.innerHTML = `
            <h3>① 模型要學會什麼？</h3>
            <p>這題要學的是倒 V 形的 y = −|x|。先取 x 的絕對值，再加負號。當 x = ${sample.x}，正解 y 就是 ${sample.y}。模型只拿 x 來猜，下一步才用 y 檢查它猜得準不準。</p>
            <h3>② 模型可以調整哪些數字？</h3>
            <p><strong>參數（parameter）是模型自己可以調整的數字。</strong>這題一共有 7 個參數：a、b、c、d、out1、out2 和 bias。訓練就是反覆調整這 7 個數字，讓模型猜得更準。x 和 y 是資料給的，模型不能改。</p>
            <div class="derivation">第一顆神經元用 a = ${initial.a}、b = ${initial.b}。<br>
            第二顆神經元用 c = ${initial.c}、d = ${initial.d}。<br>
            輸出層用 out1 = ${initial.out1}、out2 = ${initial.out2} 和 bias = ${initial.bias}。</div>
            ${modified.length ? `<p>你已調整 ${modified.map(key => key + " = " + format(weights[key])).join("、")}。下方算式會使用你調整後的值。</p>` : ""}
            <h3>③ 怎麼從 z 算到 n？</h3>
            <p>先算熟悉的 ax + b，得到啟用前的值（pre-activation）z。整流線性單元（Rectified Linear Unit, ReLU）再從 0 和 z 中挑較大的值，得到神經元（neuron）的輸出 n。數字 1 和 2 用來區分兩顆神經元。</p>
            ${math.first}${math.second}
            <p class="chain-rule"><strong>為什麼一開始讓 a = 1、c = −1？</strong> 因為初始的 b 和 d 都是 0，第一顆算 max(0, x)，第二顆算 max(0, −x)。正的 x 會讓第一顆有輸出，負的 x 會讓第二顆有輸出。當 x = 0，兩顆都輸出 0。</p>
            <p>這一筆算出 n1 = ${format(model.n1)}、n2 = ${format(model.n2)}。下一步要把這兩個輸出合成一個預測值 ŷ。</p>`;
        return;
    }

    section.innerHTML = `
        <h3>① n1 和 n2 都不會小於 0，模型怎麼猜出負數？</h3>
        <p>輸出層把 n1、n2 分別乘上輸出權重（output weight）out1、out2，再加上偏差（bias）。初始的兩個輸出權重都是 −0.5，所以正的輸出乘完會變成負數。</p>
        ${math.prediction}
        <h3>② 怎麼知道猜得準不準？</h3>
        <p>ŷ 讀作「y hat」，代表模型的預測。用 ŷ 減去正解 y，得到誤差（error）e。誤差為正表示猜太高，為負表示猜太低。</p>
        ${math.loss}
        <p>這筆資料的誤差是 ${format(model.error)}，模型${model.error === 0 ? "剛好猜中" : model.error > 0 ? "猜得太高" : "猜得太低"}。把誤差平方後，猜高 1 和猜低 1 都得到 1。再乘 ½，單筆損失（loss）都是 0.5。</p>
        <h3>③ 為什麼選 ½e²？</h3>
        <p>平方會加重較大的錯誤。誤差從 1 變成 2，損失就從 0.5 變成 2，增加到四倍。乘 ½ 讓下一步微分時的 2 剛好抵消，最低點仍然在 ŷ = y。</p>
        <p class="chain-rule"><strong>誤差 e 保留方向，損失 L 衡量錯多少。</strong> 只看 L = 0.5，猜高 1 和猜低 1 都有可能。第 3 步會用曲線的斜率找回調整方向。</p>
        <p>單筆學習用 ½e²。訓練重播會把整批資料的 e² 取平均，顯示均方誤差（Mean Squared Error, MSE）。兩個畫面的數字因此可能不同。</p>`;
}

export function showUpdate(section, sample, weights, before, after, rate, name, format) {
    const math = equations(before.updated, after, sample, format);
    const gradient = before.gradients[name];
    const change = -rate * gradient;
    const comparison = after.loss < before.loss ? "下降" : after.loss > before.loss ? "上升" : "保持不變";
    // 先只改選中的參數, 再比較七個參數同步更新的結果。
    function tryValue(value) {
        const prediction = forward({ ...weights, [name]: value }, sample.x).prediction;
        const loss = (prediction - sample.y) ** 2 / 2;
        return `當 ${name} = ${format(value)}，模型預測 ${format(prediction)}，損失 L = ${format(loss)}。`;
    }
    const original = weights[name];
    const updated = before.updated[name];
    const singlePrediction = forward({ ...weights, [name]: updated }, sample.x).prediction;
    const singleLoss = (singlePrediction - sample.y) ** 2 / 2;
    const direction = gradient === 0 ? "保持原值" : gradient > 0 ? "減少" : "增加";
    const source = ["out1", "out2", "bias"].includes(name) ? 4 : 6;
    const reason = gradient === 0
        ? "這個梯度為 0，所以這次更新會保留原值。即使某一個參數不動，其他參數仍可能改變。"
        : gradient > 0
        ? "梯度是正數，表示在原值附近，參數增加一點會讓損失上升。要往下坡走，就把參數調小。"
        : "梯度是負數，表示在原值附近，參數增加一點會讓損失下降。要往下坡走，就把參數調大。";
    section.innerHTML = `
        <h3>① 只改 ${name}，往哪邊調才有機會降低損失？</h3>
        <p>上方網路圖已經顯示更新後的模型。先回到更新前，把 x 固定為 ${sample.x}，正解 y 固定為 ${sample.y}。只讓 ${name} 比原值少 0.01 或多 0.01，另外六個參數都用原值。</p>
        <div class="derivation">${tryValue(original - 0.01)}<br>
        <strong>${tryValue(original)}（原值）</strong><br>
        ${tryValue(original + 0.01)}</div>
        <p>第 ${source} 步算出損失對 ${name} 的梯度（gradient）是 ∂L/∂${name} = ${format(gradient)}。${reason}</p>
        <p>這裡的 0.01 只是用來比較兩邊的損失。梯度描述起點附近的方向，實際走 0.01 可能跨過最低點或折點。</p>
        <h3>② 為什麼 ${name} 這次會${change === 0 ? direction : direction + " " + format(Math.abs(change))}？</h3>
        <p>第 07 題的 Python 程式把學習率（learning rate）設為 ${rate}。先用它乘上梯度，再從參數原值減去乘積。</p>
        <div class="derivation">學習率 × 梯度 = ${rate} × (${format(gradient)}) = ${format(rate * gradient)}<br>
        新的 ${name} = 原值 − 學習率 × 梯度<br>
        = ${format(original)} − (${format(rate * gradient)})<br>
        ${gradient < 0 ? `= ${format(original)} + ${format(change)}<br>` : ""}
        = ${format(updated)}</div>
        <p>${gradient < 0 ? `減去負數等於加上正數，所以 ${name} 從 ${format(original)} 增加到 ${format(updated)}。` :
            gradient > 0 ? `減去正數會讓參數變小，所以 ${name} 從 ${format(original)} 減少到 ${format(updated)}。` :
            `減去 0 不會改變 ${name}，所以它仍然是 ${format(original)}。`}</p>
        <p class="chain-rule"><strong>反向傳播（backpropagation）算出損失對每個參數的梯度。梯度下降法（gradient descent）用這些梯度更新參數。</strong><br>公式用減法，讓參數朝損失下降的方向移動。學習率決定每次把梯度縮放多少。</p>
        <h3>③ 只更新 ${name}，跟七個參數一起更新，結果一樣嗎？</h3>
        <p>先只把 ${name} 換成剛才算出的值，另外六個參數都不動。${tryValue(updated)}</p>
        <p>實際訓練會一起套用七個更新值。第 4 步算出 out1、out2、bias 的梯度，第 6 步算出 a、b、c、d 的梯度。這七個梯度都要使用同一組舊參數，否則先改 out1 就會連帶改變第 4 步傳給 n1 的梯度。</p>
        <p>下面把七個新值全部代回第 1 步，重新算一次 n1、n2。你可以在頁尾表格點選其他參數，回來比較它的更新過程。</p>
        ${math.first}${math.second}
        <h3>④ 七個參數一起更新後，這一筆猜得更準了嗎？</h3>
        <p>接著重做第 2 步。正解 y 仍然是 ${sample.y}。</p>
        ${math.prediction}${math.loss}
        <p>只更新 ${name} 時，損失是 ${format(singleLoss)}。七個參數一起更新後，損失是 ${format(after.loss)}。</p>
        <p class="chain-rule">模型原先猜 ${format(before.prediction)}，更新後猜 ${format(after.prediction)}。單筆損失從 ${format(before.loss)} 變成 ${format(after.loss)}，這次<strong>損失${comparison}</strong>。</p>
        <p>${after.loss > before.loss ? "梯度指出起點附近的下降方向。一次走太遠，損失仍可能上升。" : "這裡只檢查選定的這一筆資料。"}Python 訓練時會逐筆更新，跑完 13 筆才記錄一輪（epoch）。這裡重看步驟時會沿用本次試算的起點。</p>`;
}
