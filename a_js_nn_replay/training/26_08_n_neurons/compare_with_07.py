"""確認 08 只是換收納方式: 2 顆時, 每更新一次都要跟 07 算出一樣的數字

用法: uv run a_js_nn_replay/training/26_08_n_neurons/compare_with_07.py
"""
import importlib.util
from pathlib import Path

import numpy as np

from KeyVal import KeyVal
from main import create_neurons, train_one

# 07 的檔名也叫 main.py, 直接 import 會撞名, 所以指定路徑載入
path_07 = Path(__file__).resolve().parents[1] / "26_07_abs_down" / "main.py"
spec = importlib.util.spec_from_file_location("main_07", path_07)
main_07 = importlib.util.module_from_spec(spec)
spec.loader.exec_module(main_07)

STEP_SIZE = 0.05
EPOCHS = 200

if __name__ == "__main__":
    answers = [KeyVal(x, -abs(x)) for x in np.arange(-3, 3.1, 0.5)]
    params_07 = [1.0, 0.0, -1.0, 0.0, -0.5, -0.5, 0.0]   # a, b, c, d, out1, out2, bias
    hidden_neurons, out_neuron = create_neurons(2)

    biggest_difference = 0.0
    for _ in range(EPOCHS):
        for ans in answers:
            all_gradients = main_07.gradients(*params_07, ans)
            params_07 = [param - gradient * STEP_SIZE for param, gradient in zip(params_07, all_gradients)]

            train_one(hidden_neurons, out_neuron, ans, STEP_SIZE)
            n1, n2 = hidden_neurons
            params_08 = [n1.weights[0], n1.bias, n2.weights[0], n2.bias, *out_neuron.weights, out_neuron.bias]

            difference = max(abs(old - new) for old, new in zip(params_07, params_08))
            biggest_difference = max(biggest_difference, difference)

    print(f"更新了 {EPOCHS * len(answers)} 次, 7 個參數最大的差距: {biggest_difference:.1e}")
    print("OK, 跟 07 一樣" if biggest_difference < 1e-10 else "不一樣! 改收納方式時改壞了")
