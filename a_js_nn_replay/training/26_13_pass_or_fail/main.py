import math

import numpy as np
from KeyVal import KeyVal
from notes import NOTES

# 記錄參數給網頁重播用
import sys
from pathlib import Path
sys.path.append(str(Path(__file__).resolve().parents[1]))
from training_recorder import TrainingRecorder

# 二元分類: 輸入讀了幾小時, 猜會不會及格。答案只有兩種: 1 = 及格, 0 = 不及格
#
# 跟 01 一樣只有一顆 neuron, 只多兩樣東西:
#   sigmoid        把 ax + b 壓到 0 到 1 之間, 當作「及格的機率」
#   cross entropy  換一種算誤差的方式, 取代 MSE

def ax_plus_b(a: float, b: float, x: float):
    return a * x + b

def sigmoid(z):
    """把任何數字壓到 0 到 1 之間。例: -2 → 0.12, 0 → 0.5, 2 → 0.88"""
    return 1 / (1 + math.exp(-z))

def forward(a, b, x):
    """回傳及格的機率。例: 0.73 代表模型認為有 73% 的機會及格"""
    return sigmoid(ax_plus_b(a, b, x))

def cross_entropy(predict, answer):
    """這一筆猜得多糟: 先看模型給「真正的結果」多少機率, 給得越低, 罰得越重

    例: 真的及格, 模型說 90% 會及格 → 0.11;  說 50% → 0.69;  說 1% → 4.61
    """
    probability_of_truth = predict if answer == 1 else 1 - predict
    return -math.log(probability_of_truth)

def gradients(a, b, ans):
    """用一筆資料, 算出 a、b 各要修多少 (還沒乘 step size)

    sigmoid 和 cross entropy 的微分乘在一起會互相約掉, 只剩 predict - 答案, 跟 01 一模一樣
    例: 讀 3 小時, 答案 0, 參數都是 0 → predict = 0.5, gradient = 0.5, a 要修 0.5 * 3 = 1.5
    """
    gradient = forward(a, b, ans.key) - ans.val
    return gradient * ans.key, gradient


if __name__ == "__main__":
    # 12 個學生: (讀了幾小時, 有沒有及格)。讀 2.5 小時的及格、讀 4 小時的沒及格, 所以沒有一條線能全部分對
    answers = [
        KeyVal(0.5, 0), KeyVal(1, 0), KeyVal(1.5, 0), KeyVal(2, 0),
        KeyVal(2.5, 1), KeyVal(3, 0), KeyVal(3.5, 1), KeyVal(4, 0),
        KeyVal(4.5, 1), KeyVal(5, 1), KeyVal(5.5, 1), KeyVal(6, 1),
    ]

    a, b = 0.0, 0.0   # 一開始不管讀幾小時, 都猜 50%
    step_size = 0.05
    epochs = 500

    recorder = TrainingRecorder(
        "13 會不會及格：讀書時數 → 機率",
        answers,
        takeaway="sigmoid 把直線壓成 S 形，ŷ 一定在 0 到 1 之間，當作及格的機率。"
                 "虛線是分界：ŷ 剛好 50%，右邊就猜會及格。",
        notes=NOTES,
        step_size=step_size,
        output_function="sigmoid",
    )

    def record(epoch):
        """記下目前的參數, 網頁上就是一格畫面。回傳平均的 cross entropy, 讓下面印出來"""
        loss = np.mean([cross_entropy(forward(a, b, ans.key), ans.val) for ans in answers])
        recorder.record(epoch, layers=[], output=([a], b), loss=loss)
        return loss

    record(0)   # 訓練前

    # ---------- 訓練 ----------
    for i in range(epochs):
        for ans in answers:
            a_gradient, b_gradient = gradients(a, b, ans)
            a -= a_gradient * step_size
            b -= b_gradient * step_size

        # 前 100 個 epoch 變化最快, 每個都記; 之後每 5 個記一次
        if i < 100 or (i + 1) % 5 == 0:
            loss = record(i + 1)
        if (i + 1) % 50 == 0:
            print(f"epoch {i + 1:>3}: cross entropy {loss:.4f}  a={a:.2f}, b={b:.2f}, 分界 = {-b / a:.2f} 小時")

    recorder.save("pass_or_fail")

    # ---------- 猜猜看 ----------
    for hours in (1, 3, 3.5, 6):
        predict = forward(a, b, hours)
        print(f"讀 {hours} 小時: 及格的機率 {predict:.0%} → 猜{'及格' if predict > 0.5 else '不及格'}")

    correct = sum((forward(a, b, ans.key) > 0.5) == (ans.val == 1) for ans in answers)
    print(f"{len(answers)} 個學生猜對 {correct} 個")
