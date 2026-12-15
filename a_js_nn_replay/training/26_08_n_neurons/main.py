import numpy as np
from KeyVal import KeyVal
from Neuron import Neuron

# 記錄參數給網頁重播用
import sys
from pathlib import Path
sys.path.append(str(Path(__file__).resolve().parents[1]))
from training_recorder import TrainingRecorder

# 題目跟 07 一樣是倒 V: y = -|x|, 算法也一樣, 只換參數的收納方式
#
#   07: a, b, c, d, out1, out2   每多一顆就要多 3 個變數、多抄 3 行更新
#   08: hidden_neurons = [n1, n2, ...]   用迴圈跑, 幾顆都是同一份程式
#
# 對照: a, b → hidden_neurons[0].weights[0], hidden_neurons[0].bias
#       c, d → hidden_neurons[1].weights[0], hidden_neurons[1].bias
#       out1, out2, bias → out_neuron.weights[0], out_neuron.weights[1], out_neuron.bias
#
# 用法: uv run a_js_nn_replay/training/26_08_n_neurons/main.py 4   # 後面放想要幾顆, 不寫就是 4

# 每種顆數的重點不同; 沒寫的網頁上就不顯示
TAKEAWAYS = {
    1: "一顆 ReLU 只有一邊是斜的，所以只貼準 x 大於 1.23 那一段。其他地方它輸出 0，只剩 bias，只能都猜 −1.23。",
    4: "程式跟 2 顆時一樣，只改了顆數。右邊由 n1、n3 分著做，左邊由 n2、n4 分著做。"
       "倒 V 只有一個折點，其實 2 顆就夠了。",
}

def relu(x):
    return max(0.0, x)

def ax_plus_b(a: float, b: float, x: float):
    return a * x + b

def create_neurons(count):
    """準備起始值。count = 2 時跟 07 一模一樣

    weight 依序是 1, -1, 1/2, -1/2, 1/3 ...: 一顆往右開、一顆往左開
    每顆都要不一樣, 不然修正量也一樣, 會永遠學成同一顆
    """
    hidden_neurons = []
    for i in range(count):
        direction = 1 if i % 2 == 0 else -1
        hidden_neurons.append(Neuron(weights=[direction / (i // 2 + 1)], bias=0.0))
    out_neuron = Neuron(weights=[-0.5] * count, bias=0.0)
    return hidden_neurons, out_neuron

def forward(hidden_neurons, out_neuron, x):
    """回傳 predict 和每顆的輸出 [n1, n2, ...]"""
    outputs = [relu(ax_plus_b(neuron.weights[0], neuron.bias, x)) for neuron in hidden_neurons]
    # 最後加總的也是一顆 neuron: 每個輸入 * 自己的 weight, 加起來, 再加 bias
    predict = sum(output * weight for output, weight in zip(outputs, out_neuron.weights)) + out_neuron.bias
    return predict, outputs

def train_one(hidden_neurons, out_neuron, ans, step_size):
    """拿一筆資料, 更新所有參數"""
    predict, outputs = forward(hidden_neurons, out_neuron, ans.key)
    gradient = predict - ans.val

    # 先把每顆 hidden 的 gradient 算好, 再開始更新。跟 07 一樣: 誤差要乘自己的 output weight, 門關著就是 0
    hidden_gradients = []
    for i in range(len(hidden_neurons)):
        if outputs[i] > 0:
            hidden_gradients.append(gradient * out_neuron.weights[i])
        else:
            hidden_gradients.append(0.0)

    # 07 的 a, b, c, d, out1, out2 都在這個迴圈裡更新
    for i, neuron in enumerate(hidden_neurons):
        neuron.weights[0] -= hidden_gradients[i] * ans.key * step_size
        neuron.bias -= hidden_gradients[i] * step_size
        out_neuron.weights[i] -= gradient * outputs[i] * step_size
    out_neuron.bias -= gradient * step_size   # 只有一個, 不用放進迴圈


if __name__ == "__main__":
    # y = -|x|
    answers = [KeyVal(x, -abs(x)) for x in np.arange(-3, 3.1, 0.5)]

    neuron_count = int(sys.argv[1]) if len(sys.argv) > 1 else 4
    hidden_neurons, out_neuron = create_neurons(neuron_count)
    step_size = 0.05
    epochs = 200

    recorder = TrainingRecorder(
        f"08 用 list 管理，{neuron_count} 顆 ReLU：y = -|x|",
        answers,
        takeaway=TAKEAWAYS.get(neuron_count, ""),
        step_size=step_size,
    )

    def record(epoch):
        """記下目前的參數, 網頁上就是一格畫面。回傳 MSE, 讓下面印出來"""
        errors = [forward(hidden_neurons, out_neuron, ans.key)[0] - ans.val for ans in answers]
        mse = np.mean(np.square(errors))
        recorder.record(
            epoch,
            layers=[[(neuron.weights, neuron.bias) for neuron in hidden_neurons]],
            output=(out_neuron.weights, out_neuron.bias),
            loss=mse,
        )
        return mse

    record(0)   # 訓練前

    # ---------- 訓練 ----------
    for i in range(epochs):
        for ans in answers:
            train_one(hidden_neurons, out_neuron, ans, step_size)

        mse = record(i + 1)
        if (i + 1) % 20 == 0:
            print(f"epoch {i + 1:>3}: MSE {mse:.6f}")

    recorder.save(f"n_neurons_{neuron_count}")

    # ---------- 看每顆學成什麼樣子 ----------
    for i, neuron in enumerate(hidden_neurons):
        slope = neuron.weights[0] * out_neuron.weights[i]
        side = "右邊" if neuron.weights[0] > 0 else "左邊"
        print(f"n{i + 1}: 負責{side}, 貢獻的斜率 {neuron.weights[0]:.4f} * {out_neuron.weights[i]:.4f} = {slope:.4f}")
    print(f"bias: {out_neuron.bias:.4f}")
