"""第 14 題用同樣四筆資料，比較單顆神經元和多一層的模型。"""
import sys
from pathlib import Path
from typing import NamedTuple

import numpy as np
from notes import NOTES

sys.path.append(str(Path(__file__).resolve().parents[1]))
from training_recorder import TrainingRecorder


class InputOutput(NamedTuple):
    input1: int
    input2: int
    output1: int


# 互斥或（Exclusive OR, XOR）只在兩個輸入不同時輸出 1。
ANSWERS = [InputOutput(0, 0, 0), InputOutput(0, 1, 1), InputOutput(1, 0, 1), InputOutput(1, 1, 0)]
STEP_SIZE = 0.5
EPOCHS = 450


def initial_parameters(has_hidden):
    # 每列依序放兩個權重和偏差值。兩版的輸出層都從同一組數字開始。
    # 固定一組能讓兩顆都學到的起點，方便重播時對照。
    hidden = [[0.3, 0.6, -0.4], [0.8, -0.5, 0.7]] if has_hidden else []
    return np.array([*hidden, [0.8, -0.6, 0.2]])


def forward(parameters, answer):
    inputs = np.array([answer.input1, answer.input2])
    hidden, output = parameters[:-1], parameters[-1]

    # 沒有隱藏層時，輸出層直接讀 a、b。有隱藏層時，改讀 n1、n2。
    features = inputs
    if len(hidden):
        features = np.maximum(0, hidden[:, :2] @ inputs + hidden[:, 2])
    total = output[:2] @ features + output[2]
    return features, 1 / (1 + np.exp(-total))


def gradients(parameters, answer):
    features, predict = forward(parameters, answer)
    # 沿用第 13 題，sigmoid 搭配交叉熵（cross entropy）後只剩預測值減答案。
    error = predict - answer.output1
    changes = np.zeros_like(parameters)
    changes[-1] = error * np.array([*features, 1])

    # 輸出層把誤差沿各自的權重傳回來。門關著的神經元不更新。
    for index in range(len(parameters) - 1):
        if features[index] > 0:
            hidden_error = error * parameters[-1, index]
            changes[index] = hidden_error * np.array([answer.input1, answer.input2, 1])
    return changes


def loss(parameters):
    probabilities = [forward(parameters, answer)[1] for answer in ANSWERS]
    return -np.mean([np.log(prob if answer.output1 else 1 - prob) for prob, answer in zip(probabilities, ANSWERS)])


def train(has_hidden):
    parameters = initial_parameters(has_hidden)
    variant = "2 顆隱藏神經元" if has_hidden else "1 顆輸出神經元"
    recorder = TrainingRecorder(
        f"14 互斥或 XOR，{variant}", ANSWERS,
        takeaway=("隱藏層讓兩個斜對角各自形成一塊高機率區。圓圈內的數字是真實答案，旁邊顯示模型猜 1 的機率。"
                  if has_hidden else "單顆神經元只能用一條直線分區。圓圈內的數字是真實答案，旁邊顯示模型猜 1 的機率。"),
        notes=NOTES, inputs=("a", "b"), step_size=STEP_SIZE, output_function="sigmoid",
    )
    for epoch in range(EPOCHS + 1):
        if epoch:
            # 四筆一起更新，避免最後一筆對分界線的影響特別大。
            average = np.mean([gradients(parameters, answer) for answer in ANSWERS], axis=0)
            parameters -= STEP_SIZE * average

        if epoch <= 100 or epoch % 5 == 0:
            hidden = [(row[:2], row[2]) for row in parameters[:-1]]
            output = (parameters[-1, :2], parameters[-1, 2])
            recorder.record(epoch, layers=[hidden] if has_hidden else [], output=output, loss=loss(parameters))

    print(f"{variant} 的平均交叉熵為 {loss(parameters):.6f}")
    for answer in ANSWERS:
        predict = forward(parameters, answer)[1]
        print(f"輸入 {answer[:2]} 時，模型給 1 的機率為 {predict:.2%}，答案是 {answer.output1}。")
    return recorder


if __name__ == "__main__":
    train(False).save("xor_linear")
    train(True).save("xor_hidden")
