"""兩層 ReLU 學 W 形: y = ||x| - 1|, 存成 data/w_seed<N>.json

    x ──┬─ n1 ─┬─╳─┬─ m1 ─┬── Σ ──→ ŷ
        └─ n2 ─┘   └─ m2 ─┘
        第一層       第二層
        折直線       把第一層折好的形狀再折一次

用法: uv run a_js_nn_replay/training/record_w.py 132 25   # 後面放想試的 seed, 可以一次好幾個
"""
import random
import sys
from pathlib import Path
from types import SimpleNamespace

import numpy as np

# Neuron (隨機的 weights 與 bias) 直接用自由落體練習的
REPO_ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO_ROOT / "5_1_freefall_hidden"))

from Neuron import Neuron
from training_recorder import TrainingRecorder

EPOCHS = 2000
LEARNING_RATE = 0.03

# 每個 seed 的重點不同; 沒寫的 seed 網頁上就不顯示
TAKEAWAYS = {
    132: "第二層看不到 x，只看得到 n1、n2 折好的形狀，然後再折一次。"
         "中間 x = 0 的尖角，就是 m2 自己折出來的。",
    25: "跟 seed 132 只差在起點。n1、n2 都折在 x = 1，沒有人顧 x = −1；"
        "左邊的資料讓 m1、m2 的門全關，只推得動 bias，所以補不回來。",
}

ANSWERS = [SimpleNamespace(key=x, val=abs(abs(x) - 1)) for x in np.arange(-2, 2.01, 0.25).tolist()]


def relu(z):
    return max(0.0, z)


def weighted_sum(neuron, inputs):
    """每顆 neuron 都一樣: 每個輸入 × 自己的 weight, 加起來, 再加 bias"""
    return sum(weight * value for weight, value in zip(neuron.weights, inputs)) + neuron.bias


def forward(x, layer1, layer2, out):
    n = [relu(weighted_sum(neuron, [x])) for neuron in layer1]   # 第一層看 x
    m = [relu(weighted_sum(neuron, n)) for neuron in layer2]     # 第二層看不到 x, 只看得到 n
    return weighted_sum(out, m), n, m


def train_one(x, y, layer1, layer2, out):
    """拿一筆資料更新所有參數 (backprop)"""
    y_hat, n, m = forward(x, layer1, layer2, out)

    # 先從後往前, 算出每顆 neuron 要負多少責任 (全部算完才更新, 不然會用到改過的 weight)
    out_blame = y_hat - y
    # m 的責任 = 後面的責任 × 連過去的 weight; 門關著 (輸出 0) 就沒有責任
    m_blames = [out_blame * out.weights[j] if m[j] > 0 else 0.0 for j in range(len(layer2))]
    # n 同時連到每一顆 m, 所以要把每一條線傳回來的責任加起來
    n_blames = [
        sum(m_blames[j] * layer2[j].weights[i] for j in range(len(layer2))) if n[i] > 0 else 0.0
        for i in range(len(layer1))
    ]

    adjust(out, out_blame, m)
    for neuron, blame in zip(layer2, m_blames):
        adjust(neuron, blame, n)
    for neuron, blame in zip(layer1, n_blames):
        adjust(neuron, blame, [x])


def adjust(neuron, blame, inputs):
    """每個 weight 依「責任 × 它的輸入」修正; bias 的輸入永遠是 1"""
    for k, value in enumerate(inputs):
        neuron.weights[k] -= LEARNING_RATE * blame * value
    neuron.bias -= LEARNING_RATE * blame


def mean_squared_error(network):
    return np.mean([(forward(ans.key, *network)[0] - ans.val) ** 2 for ans in ANSWERS])


def create_network(seed):
    random.seed(seed)
    layer1 = [Neuron(input_cnt=1) for _ in range(2)]
    layer2 = [Neuron(input_cnt=2) for _ in range(2)]
    return layer1, layer2, Neuron(input_cnt=2)


def should_record(epoch):
    """前 100 個 epoch 變化最快, 每個都記; 之後每 10 個記一次"""
    return epoch <= 100 or epoch % 10 == 0


def train_and_record(seed):
    network = create_network(seed)
    layer1, layer2, out = network
    recorder = TrainingRecorder(f"W 形 y = ||x|-1|，兩層（seed {seed}）", ANSWERS, TAKEAWAYS.get(seed, ""))

    def record(epoch):
        recorder.record(
            epoch=epoch,
            layers=[[(neuron.weights, neuron.bias) for neuron in layer] for layer in (layer1, layer2)],
            output=(out.weights, out.bias),
            loss=mean_squared_error(network),
        )

    record(0)   # 訓練前
    for epoch in range(1, EPOCHS + 1):
        for ans in ANSWERS:
            train_one(ans.key, ans.val, *network)
        if should_record(epoch):
            record(epoch)
    recorder.save(f"w_seed{seed}")


if __name__ == "__main__":
    for seed in sys.argv[1:] or ["132"]:   # 沒給 seed 就用學得會的 132
        train_and_record(int(seed))
