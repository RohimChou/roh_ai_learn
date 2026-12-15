"""PyTorch 自動算的, 跟自己推公式手寫的, 是不是一樣。比兩題:
    07 倒 V:  一層 2 顆,   比 gradient, 也比每次更新後的參數
    11 W 形:  兩層各 2 顆, 比每次更新後的參數

用法: uv run a_js_nn_replay/training/26_12_pytorch/compare_with_handwritten.py
"""
import importlib.util
import sys
from pathlib import Path

import numpy as np
import torch
from torch import nn

from KeyVal import KeyVal
from main import create_network, to_neurons, train_one

TRAINING_DIR = Path(__file__).resolve().parents[1]


def load_main(folder):
    """每題的檔名都叫 main.py, 直接 import 會撞名, 所以指定路徑載入"""
    sys.path.append(str(TRAINING_DIR / folder))   # 讓它找得到自己資料夾裡的 Neuron.py
    spec = importlib.util.spec_from_file_location(folder, TRAINING_DIR / folder / "main.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def biggest_difference(left, right):
    return max(abs(a - b) for a, b in zip(left, right, strict=True))


def flatten(neurons):
    """[(weights, bias), ...] 攤平成一串數字"""
    return [number for weights, bias in neurons for number in [*weights, bias]]


def compare_07():
    main_07 = load_main("26_07_abs_down")
    answers = [KeyVal(x, -abs(x)) for x in np.arange(-3, 3.1, 0.5).tolist()]
    params = [1.0, 0.0, -1.0, 0.0, -0.5, -0.5, 0.0]   # a, b, c, d, out1, out2, bias
    network = create_network()
    optimizer = torch.optim.SGD(network.parameters(), lr=0.05)

    gradient_difference = param_difference = 0.0
    for _ in range(200):
        for ans in answers:
            by_hand = main_07.gradients(*params, ans)
            params = [param - gradient * 0.05 for param, gradient in zip(params, by_hand)]

            train_one(network, optimizer, ans)
            hidden, out = network[0], network[2]
            by_torch = [   # 更新完 .grad 還在, 下一筆才會清掉
                hidden.weight.grad[0, 0], hidden.bias.grad[0],
                hidden.weight.grad[1, 0], hidden.bias.grad[1],
                out.weight.grad[0, 0], out.weight.grad[0, 1], out.bias.grad[0],
            ]
            gradient_difference = max(gradient_difference, biggest_difference(by_hand, [float(g) for g in by_torch]))
            param_difference = max(param_difference, biggest_difference(params, flatten(to_neurons(hidden) + to_neurons(out))))
    print(f"07 倒 V, 更新 {200 * len(answers)} 次: gradient 最大差距 {gradient_difference:.1e}, 參數最大差距 {param_difference:.1e}")


def compare_11():
    main_11 = load_main("26_11_two_layers_w")
    layers, out = main_11.create_network([2, 2], seed=132)

    # 多一層, 只要多寫一組 Linear 和 ReLU, 訓練的程式不用改
    network = nn.Sequential(nn.Linear(1, 2), nn.ReLU(), nn.Linear(2, 2), nn.ReLU(), nn.Linear(2, 1))
    linears = [network[0], network[2], network[4]]
    with torch.no_grad():
        for linear, neurons in zip(linears, [*layers, [out]]):   # 起始值照抄手寫版
            linear.weight[:] = torch.tensor([neuron.weights for neuron in neurons])
            linear.bias[:] = torch.tensor([neuron.bias for neuron in neurons])
    optimizer = torch.optim.SGD(network.parameters(), lr=main_11.LEARNING_RATE)

    difference = 0.0
    for _ in range(200):
        for ans in main_11.ANSWERS:
            main_11.train_one(ans.key, ans.val, layers, out)
            train_one(network, optimizer, ans)
            by_hand = flatten([(neuron.weights, neuron.bias) for layer in [*layers, [out]] for neuron in layer])
            by_torch = flatten([neuron for linear in linears for neuron in to_neurons(linear)])
            difference = max(difference, biggest_difference(by_hand, by_torch))
    print(f"11 W 形兩層, 更新 {200 * len(main_11.ANSWERS)} 次: 參數最大差距 {difference:.1e}")


if __name__ == "__main__":
    compare_07()
    compare_11()
