"""為什麼不繼續用 MSE: 一開始猜得很有把握、但完全猜反時, MSE 幾乎學不動

兩種都用同一個模型 (ax + b 再過 sigmoid)、同樣的 step size, 只有誤差的算法不同
"""
from KeyVal import KeyVal
from main import forward

STEP_SIZE = 0.05
EPOCHS = (0, 10, 50, 100, 500, 2000)
ANSWERS = [KeyVal(x, y) for x, y in zip(
    (0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5, 6), (0, 0, 0, 0, 1, 0, 1, 0, 1, 1, 1, 1))]

def gradient_of_cross_entropy(predict, answer):
    return predict - answer

def gradient_of_mse(predict, answer):
    # 多乘 sigmoid 的斜率。predict 很接近 0 或 1 時, 這個數字幾乎是 0, 猜錯了也不太會修正
    return (predict - answer) * predict * (1 - predict)

def train(a, b, gradient_of):
    """回傳 {epoch: 12 個學生猜對幾個}"""
    history = {}
    for epoch in range(max(EPOCHS) + 1):
        if epoch in EPOCHS:
            history[epoch] = sum((forward(a, b, ans.key) > 0.5) == (ans.val == 1) for ans in ANSWERS)
        for ans in ANSWERS:
            gradient = gradient_of(forward(a, b, ans.key), ans.val)
            a -= gradient * ans.key * STEP_SIZE
            b -= gradient * STEP_SIZE
    return history

if __name__ == "__main__":
    for a, b in ((0.0, 0.0), (-2.0, 6.5), (-4.0, 13.0)):
        print(f"\n起點 a={a}, b={b}: 讀 0.5 小時猜 {forward(a, b, 0.5):.1%} 及格, 讀 6 小時猜 {forward(a, b, 6):.1%} 及格")
        for name, gradient_of in (("cross entropy", gradient_of_cross_entropy), ("MSE", gradient_of_mse)):
            history = train(a, b, gradient_of)
            print(f"  {name:<14}" + "  ".join(f"{epoch}: {correct:>2}/12" for epoch, correct in history.items()))
    predict = forward(-4.0, 13.0, 6)
    print(f"\n讀 6 小時, 答案 1, 猜 {predict:.6f}: gradient 是 cross entropy {gradient_of_cross_entropy(predict, 1):.6f}, MSE {gradient_of_mse(predict, 1):.6f}")
