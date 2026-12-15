"""重跑 5_1_freefall_hidden 的訓練, 存成 data/freefall_seed<N>.json

用法: uv run a_js_nn_replay/training/record_freefall.py 8 3   # 後面放想試的 seed, 可以一次好幾個
"""
import random
import sys
from pathlib import Path

import numpy as np

# forward 與 Neuron 直接用原本練習的, 確保算的是同一個東西
REPO_ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO_ROOT / "5_1_freefall_hidden"))

from KeyVal import KeyVal
from Neuron import Neuron
from main import forward
from training_recorder import TrainingRecorder

EPOCHS = 5000
LEARNING_RATE = 0.001

# 每個 seed 的重點不同; 沒寫的 seed 網頁上就不顯示
TAKEAWAYS = {
    8: "這題有學 output weight，所以右邊的線會變粗變細。"
       "n3 一開始就死了，只靠 n1、n2 就貼準 5 個點，但點和點之間仍是直線，不是真的曲線。",
    3: "起點不好：n1、n3 一開始就死了，n2 在第 1 個 epoch 也死了（按「往前一格」看）。"
       "只剩 bias 能學，所以 x 是多少都猜 23.3，差不多是答案的平均。",
}


def should_record(epoch):
    """前 100 個 epoch 變化最快, 每個都記; 之後變慢, 每 10 個記一次"""
    return epoch <= 100 or epoch % 10 == 0


def train_and_record(seed):
    """訓練迴圈照抄 5_1_freefall_hidden/main.py (它寫在 __main__ 裡, 沒辦法 import)"""
    random.seed(seed)
    answers = [KeyVal(t, 4.9 * t ** 2) for t in (0.5, 1.0, 2.0, 2.5, 3.5)]
    hidden_neurons = [Neuron(input_cnt=1) for _ in range(3)]
    out_neuron = Neuron(input_cnt=3)

    recorder = TrainingRecorder(f"自由落體 y = 4.9x²（seed {seed}）", answers, TAKEAWAYS.get(seed, ""))

    def record(epoch):
        errors = [ans.val - forward(ans.key, hidden_neurons, out_neuron)[0] for ans in answers]
        recorder.record(
            epoch=epoch,
            layers=[[(neuron.weights, neuron.bias) for neuron in hidden_neurons]],
            output=(out_neuron.weights, out_neuron.bias),
            loss=np.mean(np.square(errors)),
        )

    record(0)   # 訓練前

    for epoch in range(1, EPOCHS + 1):
        for ans in answers:
            pred, hidden_outs = forward(ans.key, hidden_neurons, out_neuron)
            error = ans.val - pred

            # output 層: 先更新, 下面 hidden 層用的是更新後的 output weight (原練習就是這個順序)
            for i in range(len(hidden_neurons)):
                out_neuron.weights[i] += LEARNING_RATE * error * hidden_outs[i]
            out_neuron.bias += LEARNING_RATE * error

            # hidden 層: 門關著 (輸出 0) 的 neuron 不更新
            for i, neuron in enumerate(hidden_neurons):
                if hidden_outs[i] > 0:
                    neuron.weights[0] += LEARNING_RATE * error * out_neuron.weights[i] * ans.key
                    neuron.bias += LEARNING_RATE * error * out_neuron.weights[i]

        if should_record(epoch):
            record(epoch)

    recorder.save(f"freefall_seed{seed}")


if __name__ == "__main__":
    for seed in sys.argv[1:] or ["8"]:   # 沒給 seed 就用原練習的 8
        train_and_record(int(seed))
