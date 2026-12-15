import copy

import numpy as np
from KeyVal import KeyVal
from Neuron import Neuron
from notes import NOTES

# 記錄參數給網頁重播用
import sys
from pathlib import Path
sys.path.append(str(Path(__file__).resolve().parents[1]))
from training_recorder import TrainingRecorder

# 過擬合 (overfitting): 資料很少又有雜訊, 訓練太久就會把雜訊也背起來
#
# 資料分成三份, 用途不同:
#   訓練: 21 筆, 答案 = sin(x) + 雜訊。只有這份會拿來更新參數
#   驗證: 20 筆, 訓練時沒看過。用來決定該停在哪個 epoch
#   測試: 50 筆, 全部決定好之後才看一次, 當作最後的成績
#
# 用法: uv run a_js_nn_replay/training/26_10_overfitting/main.py 16   # 後面放幾顆, 不寫就是 16

EPOCHS = 8000
STEP_SIZE = 0.004
CHECK_EVERY = 20   # 每幾個 epoch 用驗證資料檢查一次
NOISE = 0.3   # 雜訊有多大: 大部分的答案會偏掉 0.3 以內
SEED = 5      # 固定亂數, 每次跑的雜訊都一樣

# 每種顆數的重點不同; 沒寫的網頁上就不顯示
TAKEAWAYS = {
    16: "訓練 MSE 一路下降，但驗證 MSE 在第 1320 個 epoch 最低，之後越練越差。"
        "看 x = 0.31：第 1320 個 epoch 猜 0.26，接近真的；最後猜 −0.04，把雜訊背起來了。",
    4: "4 顆折不了那麼多次，沒辦法每個點都遷就，所以驗證 MSE 只變差一點。"
       "但它也沒那麼準：驗證 MSE 最低 0.031，16 顆是 0.019。",
}

def relu(x):
    return max(0.0, x)

def ax_plus_b(a: float, b: float, x: float):
    return a * x + b

def create_neurons(count):
    """折點平均放在 -π 到 π, output weight 從 0 開始學。跟 09 的「平均放」一樣"""
    folds = np.linspace(-np.pi, np.pi, count, endpoint=False).tolist()
    hidden_neurons = [Neuron(weights=[1.0], bias=-fold) for fold in folds]
    out_neuron = Neuron(weights=[0.0] * count, bias=0.0)
    return hidden_neurons, out_neuron

def forward(hidden_neurons, out_neuron, x):
    """回傳 predict 和每顆的輸出 [n1, n2, ...]。跟 08 一樣"""
    outputs = [relu(ax_plus_b(neuron.weights[0], neuron.bias, x)) for neuron in hidden_neurons]
    predict = sum(output * weight for output, weight in zip(outputs, out_neuron.weights)) + out_neuron.bias
    return predict, outputs

def train_one(hidden_neurons, out_neuron, ans, step_size):
    """拿一筆資料更新所有參數。跟 08 一樣"""
    predict, outputs = forward(hidden_neurons, out_neuron, ans.key)
    gradient = predict - ans.val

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

def create_data(seed):
    """回傳 訓練、驗證、測試 三份資料。只有訓練資料有雜訊, 另外兩份用真正的 sin 當答案, 才看得出有沒有學到真的曲線"""
    random = np.random.default_rng(seed)
    training_xs = np.linspace(-np.pi, np.pi, 21)
    noises = random.normal(0, NOISE, len(training_xs))
    validation_xs = (training_xs[1:] + training_xs[:-1]) / 2   # 每兩筆訓練資料的正中間
    test_xs = random.uniform(-np.pi, np.pi, 50)

    training_data = [KeyVal(x, float(np.sin(x) + noise)) for x, noise in zip(training_xs.tolist(), noises)]
    validation_data = [KeyVal(x, float(np.sin(x))) for x in validation_xs.tolist()]
    test_data = [KeyVal(x, float(np.sin(x))) for x in test_xs.tolist()]
    return training_data, validation_data, test_data


if __name__ == "__main__":
    neuron_count = int(sys.argv[1]) if len(sys.argv) > 1 else 16
    training_data, validation_data, test_data = create_data(SEED)
    hidden_neurons, out_neuron = create_neurons(neuron_count)

    recorder = TrainingRecorder(
        f"10 過擬合，{neuron_count} 顆：y = sin(x) + 雜訊",
        training_data,
        takeaway=TAKEAWAYS.get(neuron_count, ""),
        notes=NOTES.get(neuron_count, ()),
        step_size=STEP_SIZE,
        validation=validation_data,
    )

    def record(epoch):
        """記下目前的參數, 網頁上就是一格畫面"""
        recorder.record(
            epoch,
            layers=[[(neuron.weights, neuron.bias) for neuron in hidden_neurons]],
            output=(out_neuron.weights, out_neuron.bias),
            loss=mean_squared_error(hidden_neurons, out_neuron, training_data),
        )

    record(0)   # 訓練前

    # 目前為止驗證誤差最低的那一組參數
    best_error = float("inf")
    best_epoch = 0
    best_network = None

    # ---------- 訓練 ----------
    for epoch in range(1, EPOCHS + 1):
        for ans in training_data:
            train_one(hidden_neurons, out_neuron, ans, STEP_SIZE)

        # early stopping: 驗證誤差創新低, 就把當時的參數存一份。之後變差也沒關係, 最後拿這份來用
        if epoch % CHECK_EVERY == 0:
            validation_error = mean_squared_error(hidden_neurons, out_neuron, validation_data)
            if validation_error < best_error:
                best_error = validation_error
                best_epoch = epoch
                best_network = copy.deepcopy((hidden_neurons, out_neuron))   # 要複製一份, 不然會跟著後面的訓練一起變

        # 前 100 個 epoch 變化最快, 記密一點
        if epoch % CHECK_EVERY == 0 or (epoch <= 100 and epoch % 2 == 0):
            record(epoch)

    recorder.save(f"overfitting_{neuron_count}")

    # ---------- 比較: 練到最後 vs 停在驗證最低的地方 ----------
    print(f"{'':<18}訓練 MSE  驗證 MSE  測試 MSE")
    for name, network in ((f"第 {EPOCHS} 個 epoch", (hidden_neurons, out_neuron)), (f"第 {best_epoch} 個 epoch", best_network)):
        errors = [mean_squared_error(*network, data) for data in (training_data, validation_data, test_data)]
        print(f"{name:<14}" + "  ".join(f"{error:>8.4f}" for error in errors))
