// 07 倒 V 沿用 training/26_07_abs_down/main.py 的參數名稱。
export function mapToParameters(frame) {
    const [first, second] = frame.layers[0];
    const [out1, out2] = frame.output.weights;
    return {
        a: first.weights[0], b: first.bias, c: second.weights[0], d: second.bias,
        out1, out2, bias: frame.output.bias,
    };
}

export function forward({ a, b, c, d, out1, out2, bias }, x) {
    const z1 = a * x + b;
    const z2 = c * x + d;
    const n1 = Math.max(0, z1);
    const n2 = Math.max(0, z2);
    return { z1, z2, n1, n2, prediction: n1 * out1 + n2 * out2 + bias };
}

export function learnOne(parameters, { x, y }, stepSize) {
    const values = forward(parameters, x);
    // 單筆損失取平方誤差的一半, 所以對預測值微分後剛好是 ŷ - y。
    const error = values.prediction - y;
    const incoming = [error * parameters.out1, error * parameters.out2];
    const first = values.z1 > 0 ? incoming[0] : 0;
    const second = values.z2 > 0 ? incoming[1] : 0;
    const gradients = {
        a: first * x, b: first, c: second * x, d: second,
        out1: error * values.n1, out2: error * values.n2, bias: error,
    };
    // 七個梯度都使用同一組舊參數。
    const updated = {};
    for (const name of Object.keys(parameters)) {
        updated[name] = parameters[name] - stepSize * gradients[name];
    }
    return { ...values, error, loss: error ** 2 / 2, incoming, gradients, updated };
}
