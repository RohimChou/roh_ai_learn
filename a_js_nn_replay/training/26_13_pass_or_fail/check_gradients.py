"""驗算: gradients() 的公式對不對、最後學到的參數對不對

1. 有限差分: 把參數加減一點點, 看 cross entropy 變多少, 不用公式也能算出 gradient
2. PyTorch: 同一個模型交給 autograd 算
3. 精確解: 這題有唯一的最佳參數, 用 Newton 法直接求出來, 跟慢慢訓練的結果比
"""
import numpy as np
import torch

from KeyVal import KeyVal
from main import cross_entropy, forward, gradients

EPSILON = 1e-5

def by_finite_difference(a, b, ans):
    def loss(a, b):
        return cross_entropy(forward(a, b, ans.key), ans.val)
    return (
        (loss(a + EPSILON, b) - loss(a - EPSILON, b)) / (2 * EPSILON),
        (loss(a, b + EPSILON) - loss(a, b - EPSILON)) / (2 * EPSILON),
    )

def by_pytorch(a, b, ans):
    a, b = (torch.tensor(value, dtype=torch.float64, requires_grad=True) for value in (a, b))
    predict = torch.sigmoid(a * ans.key + b)
    torch.nn.functional.binary_cross_entropy(predict, torch.tensor(float(ans.val), dtype=torch.float64)).backward()
    return a.grad.item(), b.grad.item()

def solve_exactly(xs, ys):
    """Newton 法: 除了斜率, 也用「斜率變化多快」來決定一步跨多遠, 幾步就到最低點"""
    inputs = np.column_stack([xs, np.ones(len(xs))])
    parameters = np.zeros(2)
    for _ in range(50):
        predicts = 1 / (1 + np.exp(-inputs @ parameters))
        slopes = inputs.T @ (predicts - ys)
        curvatures = inputs.T @ (inputs * (predicts * (1 - predicts))[:, None])
        parameters -= np.linalg.solve(curvatures, slopes)
    return parameters

if __name__ == "__main__":
    print("gradient           公式                  有限差分              PyTorch")
    for a, b, ans in ((0.0, 0.0, KeyVal(3, 0)), (1.4, -4.6, KeyVal(2.5, 1)), (-2.0, 6.5, KeyVal(6, 1))):
        results = [gradients(a, b, ans), by_finite_difference(a, b, ans), by_pytorch(a, b, ans)]
        print(f"x={ans.key}, 答案 {ans.val}   " + "   ".join(f"({g[0]:>8.5f}, {g[1]:>8.5f})" for g in results))
        assert np.allclose(results[0], results[1], atol=1e-5) and np.allclose(results[0], results[2], atol=1e-12)

    xs = np.array([0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5, 6])
    ys = np.array([0, 0, 0, 0, 1, 0, 1, 0, 1, 1, 1, 1])
    a, b = solve_exactly(xs, ys)
    loss = np.mean([cross_entropy(forward(a, b, x), y) for x, y in zip(xs, ys)])
    print(f"精確解: a={a:.2f}, b={b:.2f}, 分界 = {-b / a:.2f} 小時, cross entropy {loss:.4f}")
