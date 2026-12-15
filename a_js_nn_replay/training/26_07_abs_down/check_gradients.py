"""驗算 main.py 的 gradients() 有沒有寫錯

做法: 把一個參數加減一點點, 看 loss 變了多少, 就知道它真正的影響力。
      這種算法很慢, 但不用推公式, 所以拿來對答案。兩邊數字一樣, 公式就是對的。

用法: uv run a_js_nn_replay/training/26_07_abs_down/check_gradients.py
"""
from KeyVal import KeyVal
from main import forward, gradients

NAMES = ["a", "b", "c", "d", "out1", "out2", "bias"]
NUDGE = 0.00001   # 加減多少


def loss(params, ans):
    """一筆資料的誤差。前面乘 0.5, 微分後剛好是 predict - 答案, 就是 main.py 裡的 gradient"""
    return 0.5 * (forward(*params, ans.key)[0] - ans.val) ** 2


def measure(params, index, ans):
    """只動第 index 個參數, 量出 loss 的變化"""
    higher = list(params)
    lower = list(params)
    higher[index] += NUDGE
    lower[index] -= NUDGE
    return (loss(higher, ans) - loss(lower, ans)) / (2 * NUDGE)


if __name__ == "__main__":
    params = [1.0, 0.0, -1.0, 0.0, -0.5, -0.5, 0.0]   # main.py 的起始值
    # 不能拿 x = 0: 那裡剛好是折點, 左右兩邊的斜率不同, 量出來的沒有意義
    for x in (2.0, -1.5):
        ans = KeyVal(x, -abs(x))
        print(f"\nx = {x}, 答案 {ans.val}")
        for index, (name, by_formula) in enumerate(zip(NAMES, gradients(*params, ans))):
            by_measure = measure(params, index, ans)
            result = "OK" if abs(by_formula - by_measure) < 0.00001 else "不一樣!"
            print(f"  {name:<4}  公式 {by_formula + 0:>7.4f}  實際量 {by_measure + 0:>7.4f}  {result}")   # + 0: 不要印出 -0.0000
