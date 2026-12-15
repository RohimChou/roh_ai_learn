import numpy as np
from KeyVal import KeyVal
from Neuron import Neuron
from notes import FOLD_MOVING_NOTES

# 記錄參數給網頁重播用
import sys
from pathlib import Path
sys.path.append(str(Path(__file__).resolve().parents[1]))
from training_recorder import TrainingRecorder

# 用很多折湊出一條曲線: y = sin(x)
#
# 分兩段訓練, 看「折點固定」和「折點也一起學」差在哪:
#   第 1 段: 每顆的折點先放好不動, 只學 output weight 和 bias
#   第 2 段: 接著上面的結果, 折點也放開一起學
#
# 用法: uv run a_js_nn_replay/training/26_09_sin/main.py 4 left
#       第 1 個是幾顆; 第 2 個是折點一開始放哪: even = 平均放, left = 全擠在左半邊

FIXED_EPOCHS = 1000   # 第 1 段
FREE_EPOCHS = 2000    # 第 2 段
STEP_SIZE = 0.002

PLACEMENT_NAMES = {"even": "折點平均放", "left": "折點擠在左邊"}

# 每種設定的重點不同; 沒寫的網頁上就不顯示
TAKEAWAYS = {
    (4, "left"): "前 1000 個 epoch 折點不動：四個折點都在左邊，右半邊折不了，學不會。"
                 "之後 n4 的 weight 和 bias 也開始學，折點就從 −0.8 慢慢移到 1.5。",
    (4, "even"): "四個折點一開始就放得不錯，所以固定不動也學得會。第 1000 個 epoch 放開折點後，只好一點點。",
    (16, "even"): "折越多，越像曲線。16 顆的誤差只有 4 顆的百分之一左右，不過放大看，還是一段一段的直線。",
}

def relu(x):
    return max(0.0, x)

def ax_plus_b(a: float, b: float, x: float):
    return a * x + b

def place_folds(count, placement):
    """折點一開始放哪。sin 練習的範圍是 -π 到 π"""
    right_end = np.pi if placement == "even" else 0.0
    return np.linspace(-np.pi, right_end, count, endpoint=False).tolist()

def create_neurons(folds):
    """一個折點配一顆, 全部往右開: relu(x - 折點)。output weight 從 0 開始學"""
    hidden_neurons = [Neuron(weights=[1.0], bias=-fold) for fold in folds]
    out_neuron = Neuron(weights=[0.0] * len(folds), bias=0.0)
    return hidden_neurons, out_neuron

def forward(hidden_neurons, out_neuron, x):
    """回傳 predict 和每顆的輸出 [n1, n2, ...]。跟 08 一樣"""
    outputs = [relu(ax_plus_b(neuron.weights[0], neuron.bias, x)) for neuron in hidden_neurons]
    predict = sum(output * weight for output, weight in zip(outputs, out_neuron.weights)) + out_neuron.bias
    return predict, outputs

def train_one(hidden_neurons, out_neuron, ans, step_size, learn_folds):
    """拿一筆資料更新參數。跟 08 只差 learn_folds: False 的時候 hidden 不動, 折點就不會移動"""
    predict, outputs = forward(hidden_neurons, out_neuron, ans.key)
    gradient = predict - ans.val

    if learn_folds:
        for i, neuron in enumerate(hidden_neurons):
            # 門關著的不更新。這裡用的是還沒更新的 output weight, 所以要排在下面那段前面
            if outputs[i] > 0:
                hidden_gradient = gradient * out_neuron.weights[i]
                neuron.weights[0] -= hidden_gradient * ans.key * step_size
                neuron.bias -= hidden_gradient * step_size

    for i in range(len(hidden_neurons)):
        out_neuron.weights[i] -= gradient * outputs[i] * step_size
    out_neuron.bias -= gradient * step_size

def mean_squared_error(hidden_neurons, out_neuron, answers):
    return np.mean([(forward(hidden_neurons, out_neuron, ans.key)[0] - ans.val) ** 2 for ans in answers])

def fold_positions(hidden_neurons):
    """折點 = ax + b 剛好是 0 的 x"""
    return [-neuron.bias / neuron.weights[0] for neuron in hidden_neurons]

# 訓練資料 41 筆; 驗證資料取每兩筆的正中間, 訓練時從來沒看過
TRAINING_XS = np.linspace(-np.pi, np.pi, 41)
VALIDATION_XS = (TRAINING_XS[1:] + TRAINING_XS[:-1]) / 2
TRAINING_DATA = [KeyVal(x, float(np.sin(x))) for x in TRAINING_XS.tolist()]
VALIDATION_DATA = [KeyVal(x, float(np.sin(x))) for x in VALIDATION_XS.tolist()]

def straight_line_error():
    """只畫一條直線, 最好能做到多少。學完的誤差要比它小很多, 才算真的學會彎"""
    slope, intercept = np.polyfit(TRAINING_XS, np.sin(TRAINING_XS), 1)
    return np.mean((slope * VALIDATION_XS + intercept - np.sin(VALIDATION_XS)) ** 2)


if __name__ == "__main__":
    neuron_count = int(sys.argv[1]) if len(sys.argv) > 1 else 4
    placement = sys.argv[2] if len(sys.argv) > 2 else "left"
    hidden_neurons, out_neuron = create_neurons(place_folds(neuron_count, placement))

    recorder = TrainingRecorder(
        f"09 sin，{neuron_count} 顆，{PLACEMENT_NAMES[placement]}：y = sin(x)",
        TRAINING_DATA,
        takeaway=TAKEAWAYS.get((neuron_count, placement), ""),
        notes=FOLD_MOVING_NOTES if (neuron_count, placement) == (4, "left") else (),
        step_size=STEP_SIZE,
    )

    def record(epoch):
        """記下目前的參數, 網頁上就是一格畫面"""
        recorder.record(
            epoch,
            layers=[[(neuron.weights, neuron.bias) for neuron in hidden_neurons]],
            output=(out_neuron.weights, out_neuron.bias),
            loss=mean_squared_error(hidden_neurons, out_neuron, TRAINING_DATA),
        )

    def print_progress(title):
        error = mean_squared_error(hidden_neurons, out_neuron, VALIDATION_DATA)
        print(f"{title}: 驗證 MSE {error:.5f}  折點 {[round(fold, 2) for fold in fold_positions(hidden_neurons)]}")

    print(f"只畫一條直線: 驗證 MSE {straight_line_error():.5f}")
    record(0)   # 訓練前

    # ---------- 訓練 ----------
    for epoch in range(1, FIXED_EPOCHS + FREE_EPOCHS + 1):
        learn_folds = epoch > FIXED_EPOCHS
        for ans in TRAINING_DATA:
            train_one(hidden_neurons, out_neuron, ans, STEP_SIZE, learn_folds)

        # 每一段的前 100 個 epoch 變化最快, 每 2 個記一次; 之後每 20 個記一次
        epoch_in_stage = epoch - FIXED_EPOCHS if learn_folds else epoch
        if epoch % 20 == 0 or (epoch_in_stage <= 100 and epoch % 2 == 0):
            record(epoch)

        if epoch == FIXED_EPOCHS:
            print_progress("第 1 段結束, 折點固定")
    print_progress("第 2 段結束, 折點也學")

    recorder.save(f"sin_{neuron_count}_{placement}")

    # ---------- 訓練範圍外: 只看過 -π 到 π, 出了範圍會怎樣 ----------
    for x in (1.5 * np.pi, 2 * np.pi):
        print(f"範圍外 x={x:.2f}  正解 {round(np.sin(x), 2) + 0:>5.2f}  預測 {forward(hidden_neurons, out_neuron, x)[0]:>5.2f}")
