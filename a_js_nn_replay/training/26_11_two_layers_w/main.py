"""ReLU 學 W 形: y = ||x| - 1|, 幾層、每層幾顆都可以選, 存成 data/w_<每層顆數>_seed<N>.json

兩層 2+2 顆長這樣:

    x ──┬─ n1 ─┬─╳─┬─ m1 ─┬── Σ ──→ ŷ
        └─ n2 ─┘   └─ m2 ─┘
        第一層       第二層
        折直線       把第一層折好的形狀再折一次

用法: uv run a_js_nn_replay/training/26_11_two_layers_w/main.py 2+2 132 25   # 兩層各 2 顆, 後面放想試的 seed, 可以一次好幾個
      uv run a_js_nn_replay/training/26_11_two_layers_w/main.py 4 134        # 一層 4 顆
"""
import random
import sys
from pathlib import Path
from types import SimpleNamespace

import numpy as np

from Neuron import Neuron

# training_recorder.py 在上一層資料夾
sys.path.append(str(Path(__file__).resolve().parents[1]))
from training_recorder import TrainingRecorder

EPOCHS = 2000
LEARNING_RATE = 0.03
ANSWERS = [SimpleNamespace(key=x, val=abs(abs(x) - 1)) for x in np.arange(-2, 2.01, 0.25).tolist()]


def relu(z):
    return max(0.0, z)


def weighted_sum(neuron, inputs):
    """每顆 neuron 都一樣: 每個輸入 × 自己的 weight, 加起來, 再加 bias"""
    return sum(weight * value for weight, value in zip(neuron.weights, inputs)) + neuron.bias


def forward(x, layers, out):
    """回傳 ŷ 與每一站的值: values[0] 是 [x], values[1] 是第一層的輸出, values[2] 是第二層的輸出…"""
    values = [[x]]
    for layer in layers:
        # 每一層只看得到前一站的值, 所以第二層看不到 x
        values.append([relu(weighted_sum(neuron, values[-1])) for neuron in layer])
    return weighted_sum(out, values[-1]), values


def train_one(x, y, layers, out):
    """拿一筆資料更新所有參數 (backprop)"""
    y_hat, values = forward(x, layers, out)

    # 從後往前, 算出每顆 neuron 要負多少責任 (全部算完才更新, 不然會用到改過的 weight)
    out_blame = y_hat - y
    blames_by_layer = []
    next_layer, next_blames = [out], [out_blame]
    for layer, outputs in zip(reversed(layers), reversed(values)):
        # 一顆會連到後一層的每一顆, 所以要把每條線傳回來的責任 (後面的責任 × 那條線的 weight) 加起來
        # 門關著 (輸出 0) 就沒有責任
        blames = [
            sum(blame * neuron.weights[i] for neuron, blame in zip(next_layer, next_blames)) if outputs[i] > 0 else 0.0
            for i in range(len(layer))
        ]
        blames_by_layer.insert(0, blames)
        next_layer, next_blames = layer, blames

    adjust(out, out_blame, values[-1])
    for layer, blames, inputs in zip(layers, blames_by_layer, values):
        for neuron, blame in zip(layer, blames):
            adjust(neuron, blame, inputs)


def adjust(neuron, blame, inputs):
    """每個 weight 依「責任 × 它的輸入」修正; bias 的輸入永遠是 1"""
    for k, value in enumerate(inputs):
        neuron.weights[k] -= LEARNING_RATE * blame * value
    neuron.bias -= LEARNING_RATE * blame


def train_one_epoch(layers, out):
    for ans in ANSWERS:
        train_one(ans.key, ans.val, layers, out)


def mean_squared_error(layers, out):
    return np.mean([(forward(ans.key, layers, out)[0] - ans.val) ** 2 for ans in ANSWERS])


def create_network(layer_sizes, seed):
    """layer_sizes: 每層幾顆, 例: [2, 2] 是兩層各 2 顆, [4] 是一層 4 顆"""
    random.seed(seed)
    layers, input_cnt = [], 1
    for size in layer_sizes:
        layers.append([Neuron(input_cnt) for _ in range(size)])
        input_cnt = size   # 這層有幾顆, 下一層就有幾個輸入
    return layers, Neuron(input_cnt)


# ---------- 以下是存檔給網頁用的 ----------

# 每組 (每層顆數, seed) 的重點; 沒寫的, 網頁上就不顯示
TAKEAWAYS = {
    ("2+2", 132): "第二層看不到 x，只看得到 n1、n2 折好的形狀，然後再折一次。"
                  "中間 x = 0 的尖角，就是 m2 自己折出來的。",
    ("2+2", 25): "跟 seed 132 只差在起點。n1、n2 都折在 x = 1，沒有人顧 x = −1；"
                 "左邊的資料讓 m1、m2 的門全關，只推得動 bias，所以補不回來。",
    ("4", 134): "一層也學得會 W，只是每顆只能折一次，所以要 4 顆：n1、n2 顧 x = −1，n3 顧 0，n4 顧 1。"
                "n3 的 output weight 是負的，才能把中間往下折。",
}

# 網頁最下面的說明, W 的每份資料都放同一份。表格的數字由 count_w_seeds.py 跑出來
NOTES = [
    {
        "title": "W 一定要兩層才學得會嗎？",
        "body": [
            "不用，一層也可以，而且這題一層反而更容易學會。",
            {
                "header": ["網路", "學會的 seed"],
                "rows": [
                    ["一層 3 顆", "0 / 150，顆數不夠"],
                    ["一層 4 顆", "14 / 150"],
                    ["一層 8 顆", "114 / 150"],
                    ["兩層 2+2 顆", "1 / 150"],
                ],
            },
            "為什麼一層要 4 顆：W 有三個折點，一層的每顆只能折一次，再多一顆調整兩端的斜率，4 顆剛好畫得出來。",
            "為什麼兩層這麼難：2+2 顆也畫得出 W，但每顆都不能浪費，起點差一點就卡住。多放幾顆，學會的機會就高很多。",
            "怎麼算的：每種網路各用 150 個 seed 當起點，訓練 2000 個 epoch，MSE 低於 0.001 就算學會。",
        ],
    },
]

LAYER_NAMES = {1: "一層", 2: "兩層", 3: "三層"}


def should_record(epoch):
    """前 100 個 epoch 變化最快, 每個都記; 之後每 10 個記一次"""
    return epoch <= 100 or epoch % 10 == 0


def train_and_record(shape, seed):
    """shape: 每層顆數, 用 + 分開。例: 2+2 是兩層各 2 顆, 4 是一層 4 顆"""
    layer_sizes = [int(size) for size in shape.split("+")]
    layers, out = create_network(layer_sizes, seed)
    recorder = TrainingRecorder(
        f"11 W 形，{LAYER_NAMES.get(len(layers), f'{len(layers)} 層')}：y = ||x|-1|（seed {seed}）",
        ANSWERS,
        takeaway=TAKEAWAYS.get((shape, seed), ""),
        notes=NOTES,
        step_size=LEARNING_RATE,
    )

    def record(epoch):
        recorder.record(
            epoch=epoch,
            layers=[[(neuron.weights, neuron.bias) for neuron in layer] for layer in layers],
            output=(out.weights, out.bias),
            loss=mean_squared_error(layers, out),
        )

    record(0)   # 訓練前
    for epoch in range(1, EPOCHS + 1):
        train_one_epoch(layers, out)
        if should_record(epoch):
            record(epoch)
    recorder.save(f"w_{shape.replace('+', '-')}_seed{seed}")


if __name__ == "__main__":
    if len(sys.argv) < 3:
        sys.exit(__doc__)   # 參數不夠就印出上面的用法
    for seed in sys.argv[2:]:
        train_and_record(sys.argv[1], int(seed))
