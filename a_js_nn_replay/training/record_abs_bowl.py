"""重跑 26_06_abs_bowl 的訓練, 把每個 epoch 的參數存成 data/abs_bowl.json"""
import sys
from pathlib import Path

import numpy as np

# 模型直接用快照裡的 model.py, 確保算的是同一個東西 (資料夾名稱是數字開頭, 不能直接 import)
REPO_ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO_ROOT / "26_06_abs_bowl"))

from KeyVal import KeyVal
from model import ax_plus_b, forward, actual
from training_recorder import TrainingRecorder


def mean_squared_error(params, answers):
    """整批資料的平均誤差平方, 每個 epoch 結束用同一組參數算"""
    return np.mean([(forward(*params, ans.key) - ans.val) ** 2 for ans in answers])


if __name__ == "__main__":
    answers = [KeyVal(x, actual(x)) for x in np.arange(-5, 5.1, 0.5)]

    # 以下初始值與更新規則照抄 26_06_abs_bowl/main.py
    # (它的訓練寫在 __main__ 裡, 沒辦法 import, 只能抄一份)
    a, b = 0.5, 0.5
    c, d = -0.5, -0.5
    e, f = 0.3, 0.3
    g, h = 0.4, -0.4
    bias = 0.0
    step_size = 0.05
    epochs = 500

    recorder = TrainingRecorder(
        "y = |x+2| + |x| + |x-2|",
        answers,
        takeaway="每顆 ReLU 只能折一次，四顆加起來就有好幾折，拼成碗。"
                 "n1、n3 折在幾乎同一個地方，等於浪費一顆，所以還差一點沒貼準。",
    )

    def record(epoch):
        """記下目前的參數。這題沒有學 output weight, 所以都填 1"""
        recorder.record(
            epoch=epoch,
            layers=[[([a], b), ([c], d), ([e], f), ([g], h)]],
            output=([1, 1, 1, 1], bias),
            loss=mean_squared_error((a, b, c, d, e, f, g, h, bias), answers),
        )

    record(0)   # 訓練前

    for i in range(epochs):
        for ans in answers:
            gradient = forward(a, b, c, d, e, f, g, h, bias, ans.key) - ans.val

            # 門: relu 的輸入 ≤ 0 時這顆對 predict 沒影響 → 不更新
            if ax_plus_b(a, b, ans.key) > 0:
                a -= gradient * step_size * ans.key
                b -= gradient * step_size
            if ax_plus_b(c, d, ans.key) > 0:
                c -= gradient * step_size * ans.key
                d -= gradient * step_size
            if ax_plus_b(e, f, ans.key) > 0:
                e -= gradient * step_size * ans.key
                f -= gradient * step_size
            if ax_plus_b(g, h, ans.key) > 0:
                g -= gradient * step_size * ans.key
                h -= gradient * step_size
            bias -= gradient * step_size

        record(i + 1)

    recorder.save("abs_bowl")
