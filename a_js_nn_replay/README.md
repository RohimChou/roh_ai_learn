# 訓練過程重播

把 Python 訓練途中的參數存下來，用網頁重播。網頁**不會訓練**，只會播放存好的結果。

適用：一個輸入 x → 幾層 ReLU → 加總的練習（幾層、幾顆都可以）。

## 打開網頁

```bash
python3 -m http.server 8000 --directory a_js_nn_replay
```

瀏覽器打開 <http://localhost:8000>，用右上角的「練習」選單切換：

| 練習 | 看什麼 |
| :-- | :-- |
| 06 碗，4 顆 ReLU | 四段折線怎麼拼成碗 |
| 自由落體 seed 8，3 顆 ReLU | 有學 output weight，右邊的線會變粗 |
| 自由落體 seed 3，運氣不好的起點 | 三顆全死（dead ReLU），只剩 bias 在學 |
| W 形 seed 132，兩層各 2 顆 | 第二層把第一層折好的形狀再折一次 |
| W 形 seed 25，運氣不好的起點 | 第一層兩顆折在同一個地方，所以只學會半個 W |
| W 形 seed 134，一層 4 顆 | 一層也學得會 W，跟兩層的對照著看 |

每題的重點寫在網頁右圖的公式下面，有些練習最下面還有可以點開的說明。滑鼠指到表格或圖上的某個 x，就會看到那一筆從左算到右的過程。

### 打不開的時候

| 狀況 | 原因與做法 |
| :-- | :-- |
| 改完 JS 後，畫面停在「載入中」 | 瀏覽器混用了新舊 JS。按 `Cmd+Shift+R`（Windows 按 `Ctrl+Shift+R`）重新抓 |
| 直接點兩下 `index.html`，畫面停在「載入中」 | 瀏覽器不允許這樣讀取 JS 和 JSON。要用上面的指令打開 |
| 沒有網路 | 網頁要上網下載 D3，連上網路再試 |

## 資料怎麼流動

```
training/record_abs_bowl.py ──訓練並記下參數──▶ data/abs_bowl.json ──讀取──▶ 網頁
```

JSON 的欄位與範例寫在 [data/README.md](data/README.md)。

## 加一個新練習

1. 在訓練程式開頭（例：`0_clean/main.py`）加這幾行，就能用 `TrainingRecorder`：

   ```python
   import sys
   from pathlib import Path
   sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "a_js_nn_replay" / "training"))
   from training_recorder import TrainingRecorder
   ```

2. 訓練時呼叫 `record()`，最後呼叫 `save("名稱")`。用法寫在 `training/training_recorder.py` 開頭，完整例子看 `training/record_w.py`。
3. 重新整理網頁，從「練習」選單選它。

JS 不用改，選單也會自動更新。

## 想改什麼，看哪個檔

| 想改什麼 | 看哪裡 |
| :-- | :-- |
| 顏色、字級、版面 | `style.css` |
| 模型算式（例：換掉 ReLU） | `js/model.js` |
| 控制列：播放、時間軸 | `index.html` 與 `js/views/controls_view.js` |
| 左圖上方的表格：x、y（真實答案）、ŷ（模型預測） | `js/views/samples_view.js` |
| 左圖：每顆 neuron | `js/views/network_view.js` |
| 右圖標題：Σ 的公式 | `js/views/formula_view.js` |
| 右圖：predict 與訓練資料 | `js/views/output_view.js` |
| 中間的算式 | `js/views/readout_view.js` |
| 下圖：MSE | `js/views/loss_view.js` |
| 圖例 | `index.html` 與 `js/views/legend_view.js` |
| 最下面可展開的說明：內容 | 各題的訓練程式，例：`training/record_w.py` 的 `NOTES` |
| 最下面可展開的說明：怎麼畫 | `js/notes.js` |
| 播放速度 | `index.html` 的 `<select id="speed">` |
| 加一張新的圖 | 在 `js/views/` 寫一個 view，再放進 `js/main.js` 的 `views` |

使用者操作時，`main.js` 會更新 `state`，再叫每個 view 重畫。view 之間不互相呼叫。

## 重新產生資料

```bash
uv run a_js_nn_replay/training/record_abs_bowl.py
uv run a_js_nn_replay/training/record_freefall.py 8 3   # 後面放想試的 seed
uv run a_js_nn_replay/training/record_w.py 2+2 132 25   # 2+2 = 兩層各 2 顆
uv run a_js_nn_replay/training/record_w.py 4 134        # 4 = 一層 4 顆
```

想知道某種形狀的網路容不容易學會 W，用這支統計（約 5 秒）：

```bash
uv run a_js_nn_replay/training/count_w_seeds.py 3 4 8 2+2
```
