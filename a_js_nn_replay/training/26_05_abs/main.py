import matplotlib.pyplot as plt
import numpy as np

# 記錄參數給網頁重播用
import sys
from pathlib import Path
sys.path.append(str(Path(__file__).resolve().parents[1]))
from training_recorder import TrainingRecorder
from types import SimpleNamespace


def forward(hidden_weight1, hidden_bias1, hidden_weight2, hidden_bias2, inputs):
    hidden1 = np.maximum(0, hidden_weight1 * inputs + hidden_bias1)
    hidden2 = np.maximum(0, hidden_weight2 * inputs + hidden_bias2)
    return hidden1 + hidden2


inputs = np.arange(-3.0, 3.1, 0.5)
hidden_weight1, hidden_bias1 = 0.5, 0.5
hidden_weight2, hidden_bias2 = -0.5, -0.5
learning_rate = 0.2

recorder = TrainingRecorder(
    "05 V 形，2 顆 ReLU：y = |x|",
    [SimpleNamespace(key=x, val=abs(x)) for x in inputs],
    takeaway="一顆 ReLU 只有一邊是斜的。V 的兩邊都要斜，所以要兩顆：n1 管右邊，n2 管左邊，再加起來。",
    step_size=learning_rate,
)


def record(epoch):
    """記下目前的參數, 網頁上就是一格畫面。這題沒有學 output weight 和 output bias, 所以填 1 和 0"""
    parameters = (hidden_weight1, hidden_bias1, hidden_weight2, hidden_bias2)
    recorder.record(
        epoch,
        layers=[[([hidden_weight1], hidden_bias1), ([hidden_weight2], hidden_bias2)]],
        output=([1, 1], 0),
        loss=np.mean((forward(*parameters, inputs) - np.abs(inputs)) ** 2),
    )


record(0)   # 訓練前

for epoch in range(120):
    for input_value in inputs:
        raw1 = hidden_weight1 * input_value + hidden_bias1
        raw2 = hidden_weight2 * input_value + hidden_bias2
        predict = max(0.0, raw1) + max(0.0, raw2)
        error = predict - abs(input_value)

        # 兩顆共用誤差，但使用各自更新前的門。
        gradient1 = error * (raw1 > 0)
        gradient2 = error * (raw2 > 0)
        hidden_weight1 -= learning_rate * gradient1 * input_value
        hidden_bias1 -= learning_rate * gradient1
        hidden_weight2 -= learning_rate * gradient2 * input_value
        hidden_bias2 -= learning_rate * gradient2

    record(epoch + 1)

recorder.save("abs")

parameters = (hidden_weight1, hidden_bias1, hidden_weight2, hidden_bias2)
print("parameters:", parameters)
print("training MSE:", np.mean((forward(*parameters, inputs) - np.abs(inputs))**2))
for input_value in [-4, -1.25, 0.25, 2.2, 5]:
    print(input_value, forward(*parameters, input_value), abs(input_value))

# 同時畫出各顆與加總，確認左右兩臂由誰負責。
points = np.linspace(-3, 3, 121)
plt.plot(points, np.maximum(0, hidden_weight1 * points + hidden_bias1), label="hidden1")
plt.plot(points, np.maximum(0, hidden_weight2 * points + hidden_bias2), label="hidden2")
plt.plot(points, forward(*parameters, points), label="predict")
plt.plot(points, np.abs(points), linestyle="--", label="target")
plt.scatter(inputs, np.abs(inputs), label="training data")
plt.grid()
plt.legend()
plt.show()
