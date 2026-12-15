import numpy as np
import torch
from torch import nn
from KeyVal import KeyVal
from notes import NOTES

# 記錄參數給網頁重播用
import sys
from pathlib import Path
sys.path.append(str(Path(__file__).resolve().parents[1]))
from training_recorder import TrainingRecorder

# 用 PyTorch 重做 07 的倒 V: y = -|x|。資料、起始值、step size 都跟 07 一樣, 所以結果也要一樣
#
#   07 手寫的                              PyTorch
#   a, b, c, d                            nn.Linear(1, 2)    1 個輸入, 2 顆 neuron
#   relu()                                nn.ReLU()
#   out1, out2, bias                      nn.Linear(2, 1)    2 個輸入, 1 顆 (最後加總的 Σ)
#   gradients(): 自己推公式                 loss.backward()    自動算出每個參數的 gradient
#   a -= a_gradient * step_size, 共 7 行    optimizer.step()   一次更新全部

# PyTorch 預設用 32-bit 的小數, 大約只準到 7 位數。改成跟 Python 一樣的 64-bit, 才能跟 07 逐位比對
torch.set_default_dtype(torch.float64)

def create_network():
    """x → 2 顆 ReLU → 加總, 起始值跟 07 一樣"""
    network = nn.Sequential(
        nn.Linear(1, 2),
        nn.ReLU(),
        nn.Linear(2, 1),
    )
    # PyTorch 會隨機給起始值, 這裡改成 07 的。no_grad: 只是設定數字, 不是訓練, 不用記錄怎麼算的
    with torch.no_grad():
        network[0].weight[:] = torch.tensor([[1.0], [-1.0]])   # a, c
        network[0].bias[:] = torch.tensor([0.0, 0.0])          # b, d
        network[2].weight[:] = torch.tensor([[-0.5, -0.5]])    # out1, out2
        network[2].bias[:] = torch.tensor([0.0])               # bias
    return network

def train_one(network, optimizer, ans):
    """拿一筆資料更新所有參數。07 要寫 20 幾行, 這裡 5 行, 而且不管幾層、幾顆都是這 5 行"""
    predict = network(torch.tensor([ans.key]))   # forward: 資料依序經過三層, 同時記下每一步怎麼算的
    loss = 0.5 * (predict - ans.val) ** 2        # 乘 0.5, 微分後剛好是 predict - 答案, 跟 07 的 gradient 一樣
    optimizer.zero_grad()                        # 清掉上一筆的 gradient, 不清會一直累加
    loss.backward()                              # 照剛才記下的步驟往回算, 每個參數的 gradient 存在 .grad
    optimizer.step()                             # 每個參數 -= 它的 .grad * step size

def to_neurons(linear):
    """nn.Linear 把一整層的 weight 存成一張表, 一列就是一顆。拆成 (weights, bias) 給網頁用"""
    return list(zip(linear.weight.tolist(), linear.bias.tolist()))


if __name__ == "__main__":
    # y = -|x|
    answers = [KeyVal(x, -abs(x)) for x in np.arange(-3, 3.1, 0.5).tolist()]
    # 一次餵全部的資料也可以: 13 列, 一列一筆
    all_xs = torch.tensor([[ans.key] for ans in answers])
    all_ys = torch.tensor([[ans.val] for ans in answers])

    step_size = 0.05
    epochs = 200
    network = create_network()
    optimizer = torch.optim.SGD(network.parameters(), lr=step_size)   # lr = learning rate, 就是 step size

    recorder = TrainingRecorder(
        "12 PyTorch 版倒 V，2 顆 ReLU：y = -|x|",
        answers,
        takeaway="畫面跟 07 一模一樣，因為算法沒變。差別在程式：07 要自己推公式算 gradient，"
                 "這裡交給 PyTorch 的 loss.backward() 自動算。",
        notes=NOTES,
        step_size=step_size,
    )

    def record(epoch):
        """記下目前的參數, 網頁上就是一格畫面。回傳 MSE, 讓下面印出來"""
        with torch.no_grad():   # 只是量誤差, 不用記錄怎麼算的
            mse = ((network(all_xs) - all_ys) ** 2).mean().item()   # .item(): 從 tensor 拿出一般的數字
        recorder.record(epoch, layers=[to_neurons(network[0])], output=to_neurons(network[2])[0], loss=mse)
        return mse

    record(0)   # 訓練前

    # ---------- 訓練 ----------
    for i in range(epochs):
        for ans in answers:
            train_one(network, optimizer, ans)

        mse = record(i + 1)
        if (i + 1) % 20 == 0:
            print(f"epoch {i + 1:>3}: MSE {mse:.6f}")

    recorder.save("pytorch_abs_down")

    # 跟 07 最後印出來的數字對照
    (a, b), (c, d) = [(weights[0], bias) for weights, bias in to_neurons(network[0])]
    (out1, out2), bias = to_neurons(network[2])[0]
    print(f"a={a:.4f}, b={b:.4f}, c={c:.4f}, d={d:.4f}, out1={out1:.4f}, out2={out2:.4f}, bias={bias:.4f}")
