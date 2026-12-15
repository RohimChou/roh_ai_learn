import numpy as np
from KeyVal import KeyVal

# 記錄參數給網頁重播用
import sys
from pathlib import Path
sys.path.append(str(Path(__file__).resolve().parents[1]))
from training_recorder import TrainingRecorder

# 倒 V: y = -|x|
#
#        ┌→ ax + b → relu → n1 ── × out1 ─┐
#   x ───┤                                ├→ 加總 + bias → predict
#        └→ cx + d → relu → n2 ── × out2 ─┘
#
# 跟 05、06 只差一件事: n1、n2 要先乘 output weight (out1、out2) 才加進 predict
# relu 不會輸出負的, 所以要靠負的 output weight, 線才能往下彎

def relu(x):
    return max(0.0, x)

def ax_plus_b(a: float, b: float, x: float):
    return a * x + b

def forward(a, b, c, d, out1, out2, bias, x):
    n1 = relu(ax_plus_b(a, b, x))
    n2 = relu(ax_plus_b(c, d, x))
    predict = n1 * out1 + n2 * out2 + bias
    return predict, n1, n2

def gradients(a, b, c, d, out1, out2, bias, ans):
    """用一筆資料, 算出 7 個參數各要修多少 (還沒乘 step size)

    例: 拿 x = 2 這一筆, 答案 -2, 參數用下面 main 裡的起始值
        n1 = 2, n2 = 0, predict = 2 * -0.5 = -1, gradient = -1 - (-2) = 1 (猜太高)
    """
    predict, n1, n2 = forward(a, b, c, d, out1, out2, bias, ans.key)
    gradient = predict - ans.val

    # output 層: 跟一顆 neuron 一樣, 誤差 * 它的輸入, 只是輸入從 x 變成 n1、n2
    # 例: out1_gradient = 1 * 2 = 2 → 正的代表 out1 要變小 (更負), predict 才會往下
    out1_gradient = gradient * n1
    out2_gradient = gradient * n2
    bias_gradient = gradient

    # hidden 層: 這題的新東西。n1 多 1, predict 會多 1 * out1, 所以誤差傳回 n1 時要乘 out1
    # 例: n1_gradient = 1 * -0.5 = -0.5 → 負的代表 n1 要變大, 因為 n1 乘上負的 out1, n1 越大 predict 越低
    # 門: relu 輸出 0 時這顆對 predict 沒影響 → 不更新
    n1_gradient = gradient * out1 if n1 > 0 else 0.0
    n2_gradient = gradient * out2 if n2 > 0 else 0.0

    return (
        n1_gradient * ans.key, n1_gradient,   # a, b
        n2_gradient * ans.key, n2_gradient,   # c, d
        out1_gradient, out2_gradient, bias_gradient,
    )


if __name__ == "__main__":
    # y = -|x|
    answers = [KeyVal(x, -abs(x)) for x in np.arange(-3, 3.1, 0.5)]

    # n1 往右開、n2 往左開, 這樣 V 就有了; output weight 先給 -0.5, 看它能不能自己學到剛好
    a = 1.0
    b = 0.0
    c = -1.0
    d = 0.0
    out1 = -0.5
    out2 = -0.5
    bias = 0.0
    step_size = 0.05
    epochs = 200

    recorder = TrainingRecorder(
        "07 倒 V，2 顆 ReLU：y = -|x|",
        answers,
        takeaway="relu 不會輸出負的，所以要靠負的 output weight 把 V 翻過來。"
                 "output weight 沒有學到 −1，因為兩段 weight 乘起來對就好：1.20 × −0.83 ≈ −1。",
        step_size=step_size,
    )

    def record(epoch):
        """記下目前的參數, 網頁上就是一格畫面。回傳 MSE, 讓下面印出來"""
        errors = [forward(a, b, c, d, out1, out2, bias, ans.key)[0] - ans.val for ans in answers]
        mse = np.mean(np.square(errors))
        recorder.record(epoch, layers=[[([a], b), ([c], d)]], output=([out1, out2], bias), loss=mse)
        return mse

    record(0)   # 訓練前

    # ---------- 訓練 ----------
    for i in range(epochs):
        for ans in answers:
            # 7 個全部算好, 再一起更新。如果先更新 out1, 算 a、b 時就會用到改過的 out1
            a_gradient, b_gradient, c_gradient, d_gradient, out1_gradient, out2_gradient, bias_gradient = \
                gradients(a, b, c, d, out1, out2, bias, ans)

            a -= a_gradient * step_size
            b -= b_gradient * step_size
            c -= c_gradient * step_size
            d -= d_gradient * step_size
            out1 -= out1_gradient * step_size
            out2 -= out2_gradient * step_size
            bias -= bias_gradient * step_size

        mse = record(i + 1)
        if (i + 1) % 20 == 0:
            print(f"epoch {i + 1:>3}: MSE {mse:.6f}  a={a:.4f}, b={b:.4f}, c={c:.4f}, d={d:.4f}, "
                  f"out1={out1:.4f}, out2={out2:.4f}, bias={bias:.4f}")

    recorder.save("abs_down")

    # ---------- 驗證: 拿沒訓練過的 x 來猜 ----------
    print(f"\n右邊的斜率 a * out1 = {a * out1:.4f}, 左邊的斜率 c * out2 = {c * out2:.4f}  (答案是 -1 和 1)")
    for x in (-2.75, -1.25, 0.25, 2.25, -5, 5):   # 最後兩個在訓練範圍外
        predict = forward(a, b, c, d, out1, out2, bias, x)[0]
        print(f"x={x:>5}  正解 {-abs(x):>5.2f}  預測 {predict:>7.4f}  error {predict + abs(x):>+7.4f}")
