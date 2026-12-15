import json
from pathlib import Path

DATA_DIR = Path(__file__).resolve().parent.parent / "data"
INDEX_PATH = DATA_DIR / "index.json"   # 網頁下拉選單的清單


class TrainingRecorder:
    """把訓練過程存成 JSON, 給網頁重播。任何「一個輸入 x → 幾層 ReLU → 加總」的練習都能用。

    用法:
        recorder = TrainingRecorder("y = -|x|", answers)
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

    def __init__(self, title, answers, takeaway="", notes=()):
        """takeaway 與 notes 都可以不寫

        takeaway: 這題的重點, 顯示在右圖上方。約 70 個字以內才放得進兩行
        notes: 較長的說明, 顯示在網頁最下面, 點開才看得到。格式看 data/README.md 的「說明」
        """
        self.title = title
        self.takeaway = takeaway
        self.notes = list(notes)
        # float(): numpy 的數字不能直接寫進 JSON
        self.samples = [{"x": float(ans.key), "y": float(ans.val)} for ans in answers]
        self.frames = []

    def record(self, epoch, layers, output, loss):
        """記下這一刻的所有參數 (= 網頁上的一格畫面)

        epoch: 已經跑完幾個 epoch, 0 = 訓練前。可以跳著記, 例: 0, 1, 2, 10, 20
        layers: 從靠近 x 的那層開始排。每顆的 weights 數量 = 上一層有幾顆 (第一層只有 x, 所以是 1 個)
        output: 沒有學 output weight 的練習, weights 就都填 1
        """
        self.frames.append({
            "epoch": epoch,
            "loss": round(float(loss), 6),
            "layers": [[_neuron_to_dict(neuron) for neuron in layer] for layer in layers],
            "output": _neuron_to_dict(output),
        })

    def save(self, name):
        """存成 data/<name>.json, 並更新清單, 網頁的下拉選單就會出現這個練習"""
        path = DATA_DIR / f"{name}.json"
        content = {
            "title": self.title,
            "takeaway": self.takeaway,
            "notes": self.notes,
            "samples": self.samples,
            "frames": self.frames,
        }
        path.write_text(json.dumps(content, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        print(f"saved {len(self.frames)} frames -> {path}")
        update_index()


def _neuron_to_dict(neuron):
    weights, bias = neuron
    return {"weights": [round(float(weight), 4) for weight in weights], "bias": round(float(bias), 4)}


def update_index():
    """重新掃一次 data/, 把所有練習的名稱與標題寫進 index.json

    每次都整份重寫, 不是往後加, 所以刪掉或改名的檔案不會殘留在清單裡
    """
    datasets = [
        {"name": path.stem, "title": json.loads(path.read_text(encoding="utf-8"))["title"]}
        for path in sorted(DATA_DIR.glob("*.json"))
        if path != INDEX_PATH
    ]
    INDEX_PATH.write_text(json.dumps(datasets, ensure_ascii=False, indent=4) + "\n", encoding="utf-8")


if __name__ == "__main__":
    update_index()   # 手動新增或刪除 JSON 後, 直接執行這個檔來更新清單
