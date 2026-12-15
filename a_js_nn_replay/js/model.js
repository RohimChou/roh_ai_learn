// 模型的算式: 對應 Python 訓練程式的 forward。這裡只管數學, 不碰畫面。
// frame = 某個 epoch 的所有參數 { layers: [[neuron, ...], ...], output: neuron }
// neuron = { weights: [...], bias }, 最後加總的 Σ (output) 也是一顆 neuron, 只是不過 relu
// inputs = 送進模型的數字, 例: [x]、[x², x]、[a, b], 見 inputs.js

export function relu(x) {
    return Math.max(0, x);
}

/** 把任何數字壓到 0 到 1 之間, 當作機率。例: -2 → 0.12, 0 → 0.5, 2 → 0.88 */
export function sigmoid(x) {
    return 1 / (1 + Math.exp(-x));
}

/** 每顆 neuron 都一樣: 每個輸入 × 自己的 weight, 加起來, 再加 bias */
export function weightedSum(neuron, inputs) {
    return neuron.weights.reduce((sum, weight, index) => sum + weight * inputs[index], neuron.bias);
}

/**
 * 每一層、每一顆的輸出, 例 (兩層): [[n1, n2], [m1, m2]]
 * 沒有 hidden 的練習, 輸入直接送進 Σ, 就把輸入當成唯一的一層, 例: [[x², x]]
 */
export function layerOutputs(frame, inputs) {
    if (frame.layers.length === 0) return [inputs];
    let previous = inputs;   // 第一層看到的是輸入, 之後每一層看到的是上一層的輸出
    return frame.layers.map((layer) => {
        previous = layer.map((neuron) => relu(weightedSum(neuron, previous)));
        return previous;
    });
}

/** 最後的 Σ 加總出來的數字。大部分的練習這就是 ŷ; 猜機率的練習還要再過 sigmoid, 見 inputs.js 的 predict */
export function outputSum(frame, inputs) {
    return weightedSum(frame.output, layerOutputs(frame, inputs).at(-1));
}

/** 最後一層每顆 neuron 對 Σ 貢獻多少 = 自己的輸出 × output weight */
export function contributions(frame, inputs) {
    return layerOutputs(frame, inputs)
        .at(-1)
        .map((output, index) => output * frame.output.weights[index]);
}

/**
 * 每顆 neuron 是不是死了 (dead ReLU): 每一筆訓練資料都讓它輸出 0。格式同 layerOutputs
 * 輸出 0 就不會更新。第一層的死了就再也活不過來; 後面的層還有機會, 因為它的輸入會跟著前一層變
 */
export function deadNeurons(frame, samples) {
    const outputs = samples.map((sample) => layerOutputs(frame, sample.inputs));
    return frame.layers.map((layer, layerIndex) =>
        layer.map((_, neuronIndex) => outputs.every((output) => output[layerIndex][neuronIndex] === 0))
    );
}

/** 第一層的折點: weight * x + bias = 0 的那個 x。weight 是 0 就沒有折點 */
export function foldX({ weights: [weight], bias }) {
    return weight === 0 ? null : -bias / weight;
}

/**
 * 畫線要用到的 x: 兩端 + 範圍內的每個折點。每層一份, 第 k 份包含第 0~k 層的所有折點
 * ReLU 網路一定是折線, 只要這幾個點就能畫得完全準確, 不用密集取樣
 */
export function breakpointsByLayer(frame, [xMin, xMax]) {
    let xs = [xMin, xMax];
    return frame.layers.map((layer, layerIndex) => {
        // 在目前的折點之間, 這層看到的輸入都是直線, 所以正負號改變的地方可以直接用比例算出來
        const inputsAt = xs.map((x) => (layerIndex === 0 ? [x] : layerOutputs(frame, [x])[layerIndex - 1]));
        const newFolds = layer.flatMap((neuron) => {
            const sums = inputsAt.map((inputs) => weightedSum(neuron, inputs));
            return xs.slice(1).flatMap((right, index) => {
                const [before, after] = [sums[index], sums[index + 1]];
                const left = xs[index];
                return before * after < 0 ? [left + ((right - left) * before) / (before - after)] : [];
            });
        });
        // 好幾顆可能折在同一個地方 (例: 碗一開始有三顆都在 -1), 重複的點只留一個, 不然算斜率會除以 0
        xs = [...xs, ...newFolds]
            .sort((left, right) => left - right)
            .filter((x, index, sorted) => index === 0 || x - sorted[index - 1] > 1e-6);
        return xs;
    });
}

/** 一條折線上真正有轉彎的 x (前後斜率不同)。points = [[x, y], ...] */
export function foldsOfLine(points) {
    const slope = ([x1, y1], [x2, y2]) => (y2 - y1) / (x2 - x1);
    return points
        .filter((point, index) => {
            if (index === 0 || index === points.length - 1) return false;
            return Math.abs(slope(points[index - 1], point) - slope(point, points[index + 1])) > 1e-6;
        })
        .map(([x]) => x);
}
