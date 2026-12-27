import json
import math
import re
from pathlib import Path

DATA_DIR = Path(__file__).resolve().parent.parent / "data"
INDEX_PATH = DATA_DIR / "index.json"   # 網頁下拉選單的清單


class TrainingRecorder:
    """把訓練過程存成 JSON, 給網頁重播。

    能用的練習:
        一個輸入 x → 幾層 ReLU → 加總
        沒有 ReLU, 輸入直接加總 (layers 填 []), 這種可以有好幾個輸入, 也可以先把 x 算成幾次方
        上面兩種加總完都可以再過 sigmoid, 變成機率 (output_function)
        兩個輸入的二元分類也可以加 ReLU 隱藏層, 例如 14 XOR

    用法:
        recorder = TrainingRecorder("07 倒 V：y = -|x|", answers)
        recorder.record(                                # 訓練前先記一次, 之後每跑一段記一次
            epoch=0,
            layers=[                                    # 一層一個 list, 兩層就放兩個
                [([a], b), ([c], d)],                   # 每顆 neuron 是 (weights, bias)
            ],
            output=([out_weight1, out_weight2], bias),  # 最後加總的那顆, 也是 (weights, bias)
            loss=mse,
        )
        recorder.save("abs_v")                          # 存成 data/abs_v.json
    """

    def __init__(self, title, answers, takeaway="", notes=(), inputs=("x",), powers=(1,), step_size=None, validation=(),
                 output_function=None):
        """只有 title 和 answers 一定要給

        title: 前面加編號, 例: "05 V 形"。網頁的選單照 title 排序, 這樣就會照學習順序排
        takeaway: 這題的重點, 顯示在右圖上方。約 70 個字以內才放得進兩行
        notes: 較長的說明, 顯示在網頁最下面, 預設展開。格式看 data/README.md 的「說明」
        inputs: 有好幾個輸入才要寫, 例: ("a", "b")。這時 answers 要有 input1、input2、output1
        powers: 先把 x 算成幾次方再送進去才要寫, 例: (2, 1) 代表送進 x² 和 x
        step_size: 每次修正的幅度, 顯示在網頁上方。沒給就不顯示
        validation: 沒拿來訓練的資料, 格式同 answers。有給的話, 網頁會多畫一條它的誤差 (在這裡算, 不用自己傳)
        output_function: 猜機率的練習填 "sigmoid", 最後加總完會再過 sigmoid, 誤差也從 MSE 改成 cross entropy
        """
        self.title = title
        self.takeaway = takeaway
        self.notes = list(notes)
        self.inputs = list(inputs)
        self.powers = list(powers)
        self.step_size = step_size
        self.output_function = output_function
        self.samples = self._to_samples(answers)
        self.validation = self._to_samples(validation)
        self.frames = []
        if self.output_function == "sigmoid" and any(sample["y"] not in (0, 1) for sample in self.samples + self.validation):
            raise ValueError("用 sigmoid 猜機率時, 答案只能是 0 或 1")

    def _to_samples(self, answers):
        # float(): numpy 的數字不能直接寫進 JSON
        if len(self.inputs) == 1:
            return [{"x": float(ans.key), "y": float(ans.val)} for ans in answers]
        return [{"x": [float(ans.input1), float(ans.input2)], "y": float(ans.output1)} for ans in answers]

    def record(self, epoch, layers, output, loss):
        """記下這一刻的所有參數 (= 網頁上的一格畫面)

        epoch: 已經跑完幾個 epoch, 0 = 訓練前。可以跳著記, 例: 0, 1, 2, 10, 20
        layers: 從靠近 x 的那層開始排。每顆的 weights 數量 = 上一層有幾顆 (第一層看原始輸入的個數)
        output: 沒有學 output weight 的練習, weights 就都填 1
        loss: 這一刻的 MSE (用 sigmoid 的練習是平均的 cross entropy)。會用上面的參數重算一次來比對, 對不上就報錯
        """
        self._check(epoch, layers, output, loss)
        frame = {
            "epoch": epoch,
            "loss": round(float(loss), 6),
            "layers": [[_neuron_to_dict(neuron) for neuron in layer] for layer in layers],
            "output": _neuron_to_dict(output),
        }
        if self.validation:
            frame["validationLoss"] = round(self._loss(layers, output, self.validation), 8)   # 多留兩位, 才分得出哪一格最低
        self.frames.append(frame)

    def _check(self, epoch, layers, output, loss):
        """記錯就馬上停下來。不檢查的話, 網頁會安靜地畫出一張錯的圖, 很難發現"""
        def stop(reason):
            raise ValueError(f"epoch {epoch} 記錯了: {reason}")

        if self.frames and epoch <= self.frames[-1]["epoch"]:
            stop(f"epoch 要越記越大, 上一次記的是 {self.frames[-1]['epoch']}")
        if layers and self.powers != [1]:
            stop("有 ReLU 的練習不能用 powers 轉換輸入")
        if layers and len(self.inputs) > 1 and (len(self.inputs) != 2 or self.output_function != "sigmoid"):
            stop("多個輸入接 ReLU 時, 網頁只支援兩個輸入的二元分類")

        shape = [len(layer) for layer in layers]
        if self.frames and shape != [len(layer) for layer in self.frames[0]["layers"]]:
            stop(f"每層的顆數跟第一次記的不一樣, 這次是 {shape}")

        # 每顆的 weights 數量, 要等於前一層送過來幾個數字
        input_count = len(self._inputs_of(self.samples[0]))
        for layer in [*layers, [output]]:
            for weights, bias in layer:
                if len(weights) != input_count:
                    stop(f"有一顆的 weights 有 {len(weights)} 個, 但前一層送過來 {input_count} 個數字")
                if not all(math.isfinite(number) for number in [*weights, bias, loss]):
                    stop("參數變成 NaN 或無限大, 訓練發散了, 把 step size 調小再試")
            input_count = len(layer)

        expected_loss = self._loss(layers, output, self.samples)
        if not math.isclose(expected_loss, loss, rel_tol=1e-6, abs_tol=1e-9):
            loss_name = "cross entropy" if self.output_function == "sigmoid" else "MSE"
            stop(f"用記下來的參數算, {loss_name} 是 {expected_loss:.6g}, 但傳進來的 loss 是 {float(loss):.6g}。"
                 "檢查 layers 和 output 有沒有寫錯, 例: n1 的 bias 寫成 n2 的")

    def _loss(self, layers, output, samples):
        """每一筆的誤差取平均"""
        def loss_of(sample):
            predict = self._predict(layers, output, sample)
            if self.output_function == "sigmoid":
                # cross entropy: 模型給「真正的結果」多少機率, 越低罰越重。機率是 0 的話 log 會算不出來, 用很小的數代替
                probability_of_truth = predict if sample["y"] == 1 else 1 - predict
                return -math.log(max(probability_of_truth, 1e-15))
            return (predict - sample["y"]) ** 2

        return sum(loss_of(sample) for sample in samples) / len(samples)

    def _inputs_of(self, sample):
        """送進模型的數字, 例: [x]、[x², x]、[a, b]"""
        return sample["x"] if len(self.inputs) > 1 else [sample["x"] ** power for power in self.powers]

    def _predict(self, layers, output, sample):
        """用記下來的參數算 ŷ, 算法跟網頁的 js/model.js 一樣"""
        def weighted_sum(neuron, values):
            weights, bias = neuron
            return sum(weight * value for weight, value in zip(weights, values)) + bias

        values = self._inputs_of(sample)
        for layer in layers:
            values = [max(0.0, weighted_sum(neuron, values)) for neuron in layer]
        total = weighted_sum(output, values)
        # min: 加總是很大的負數時 exp 會大到算不出來, 先擋住, 結果一樣是 0
        return 1 / (1 + math.exp(min(-total, 700))) if self.output_function == "sigmoid" else total

    def save(self, name):
        """存成 data/<name>.json, 並更新清單, 網頁的下拉選單就會出現這個練習"""
        path = DATA_DIR / f"{name}.json"
        content = {
            "title": self.title,
            "takeaway": self.takeaway,
            "notes": self.notes,
            "inputs": self.inputs,
            "powers": self.powers,
            "stepSize": self.step_size,
            "outputFunction": self.output_function,
            "samples": self.samples,
            "validation": self.validation,
            "frames": self.frames,
        }
        path.write_text(json.dumps(content, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        print(f"saved {len(self.frames)} frames -> {path}")
        update_index()


def _neuron_to_dict(neuron):
    weights, bias = neuron
    return {"weights": [round(float(weight), 4) for weight in weights], "bias": round(float(bias), 4)}


def _sort_key(title):
    """直接比文字的話順序會怪怪的, 所以比較前先整理過 (只用來排序, 不會改到標題)"""
    # 「：」會排在數字後面, 害 0.05515 排到 0.05 前面 → 換成空白
    # "16 顆" 會排到 "4 顆" 前面 → 整數補成四位數, 例: 4 → 0004 (小數點後面的不補)
    return re.sub(r"(?<![\d.])\d+", lambda match: match.group().zfill(4), title.replace("：", " "))


def update_index():
    """重新掃一次 data/, 把所有練習的名稱與標題寫進 index.json, 照標題排序 (標題前面有編號)

    每次都整份重寫, 不是往後加, 所以刪掉或改名的檔案不會殘留在清單裡
    """
    datasets = [
        {"name": path.stem, "title": json.loads(path.read_text(encoding="utf-8"))["title"]}
        for path in DATA_DIR.glob("*.json")
        if path != INDEX_PATH
    ]
    datasets.sort(key=lambda dataset: _sort_key(dataset["title"]))
    INDEX_PATH.write_text(json.dumps(datasets, ensure_ascii=False, indent=4) + "\n", encoding="utf-8")


if __name__ == "__main__":
    update_index()   # 手動新增或刪除 JSON 後, 直接執行這個檔來更新清單
