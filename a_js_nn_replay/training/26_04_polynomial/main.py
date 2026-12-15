from KeyVal import KeyVal
import matplotlib.pyplot as plt
import numpy as np

# 記錄參數給網頁重播用
import sys
from pathlib import Path
sys.path.append(str(Path(__file__).resolve().parents[1]))
from training_recorder import TrainingRecorder

def ax2_plus_bx_plus_c(a: float, b: float, c: float, x: float):
    return a * (x ** 2) + b * x + c

if __name__ == "__main__":
    # y = 3x² + 2x + 1
    kv1 = KeyVal(-3.0, 22.00)  # 3*9.00 + 2*(-3.0) + 1
    kv2 = KeyVal(-2.0, 9.00)  # 3*4.00 + 2*(-2.0) + 1
    kv3 = KeyVal(-1.5, 4.75)  # 3*2.25 + 2*(-1.5) + 1
    kv4 = KeyVal(-0.5, 0.75)  # 3*0.25 + 2*(-0.5) + 1
    kv5 = KeyVal(0.0, 1.00)  # 3*0.00 + 2*( 0.0) + 1
    kv6 = KeyVal(1.0, 6.00)  # 3*1.00 + 2*( 1.0) + 1
    kv7 = KeyVal(1.5, 10.75)  # 3*2.25 + 2*( 1.5) + 1
    kv8 = KeyVal(2.5, 24.75)  # 3*6.25 + 2*( 2.5) + 1
    kv9 = KeyVal(3.0, 34.00)  # 3*9.00 + 2*( 3.0) + 1
    answers = [kv1, kv2, kv3, kv4, kv5, kv6, kv7, kv8, kv9]

    a = 0
    b = 0
    c = 0
    learning_rate = 0.05515
    points = np.linspace(-10, 10, 21)
    fig, ax = plt.subplots()

    recorder = TrainingRecorder(
        "04 多項式：y = 3x² + 2x + 1",
        answers,
        takeaway="x² 和 x 各學各的 weight，再加上 bias。step size 很接近發散，"
                 "所以 x² 的 weight 一直在 3 的上下晃，跑完 120 個 epoch 還沒停在 3。",
        powers=(2, 1),
    )

    def record(epoch):
        """記下目前的參數, 網頁上就是一格畫面"""
        errors = [ax2_plus_bx_plus_c(a, b, c, ans.key) - ans.val for ans in answers]
        recorder.record(epoch, layers=[], output=([a, b], c), loss=np.mean(np.square(errors)))

    record(0)   # 訓練前

    for i in range(120):
        for ans in answers:
            predict_val = ax2_plus_bx_plus_c(a, b, c, ans.key)
            error = predict_val - ans.val

            a -= error * learning_rate * ans.key * ans.key
            b -= error * learning_rate * ans.key
            c -= error * learning_rate

        if i % 24 == 0:
            ax.plot(points,
                    ax2_plus_bx_plus_c(a, b, c, points),
                    color='red',
                    alpha= 0.8 - i / 150,
                    linewidth=2)

        record(i + 1)

    recorder.save("polynomial")

    print(f"a: {a:.4}, {b:.4}, {c:.4}")

    ax.plot(points, 3 * points ** 2 + 2 * points + 1, linewidth=3)
    fig.show()