# 訓練過程重播

把 Python 訓練途中的參數存下來，用網頁重播。網頁**不會訓練**，只會播放存好的結果。

適用的練習有兩種：

- 一個輸入 x → 幾層 ReLU → 加總（幾層、幾顆都可以）
- 沒有 ReLU，輸入直接加總。這種可以有好幾個輸入，也可以先把 x 平方再送進去

## 打開網頁

```bash
python3 a_js_nn_replay/serve.py
```

瀏覽器打開 <http://localhost:8000>，用右上角的「練習」選單切換。選單照學習順序排，編號跟 `EXERCISES.md` 一樣，`+` 是選看的：

| 練習 | 看什麼 | 資料夾（在 `training/`） |
| :-- | :-- | :-- |
| 01 一顆 neuron | weight 從 0 學到 2 | `26_01_solve2x` |
| 02 兩個輸入 | 兩個 weight 各學各的 | `26_02_two_inputs` |
| 03 平方特徵 | 先把 x 平方，一顆 neuron 也畫得出曲線 | `26_03_x_squared` |
| 04 多項式，step size 0.001 | step size 太小，學得很慢 | `26_04_polynomial` |
| 04 多項式，step size 0.02 | step size 剛好，很快就學會 | 同上 |
| 04 多項式，step size 0.05515 | step size 在發散邊緣，MSE 會上下震盪 | 同上 |
| 04 多項式，step size 0.056 | step size 只大一點點，就發散了 | 同上 |
| 05 V 形，2 顆 ReLU | 兩顆各管一邊 | `26_05_abs` |
| 06 碗，4 顆 ReLU | 四段折線怎麼拼成碗 | `26_06_abs_bowl` |
| 07 倒 V，2 顆 ReLU | 有學 output weight，負的 output weight 把 V 翻過來 | `26_07_abs_down` |
| 07+ 自由落體 seed 3 | 起點不好，三顆全死（dead ReLU），只剩 bias 在學 | `26_07plus_freefall` |
| 07+ 自由落體 seed 8 | 有學 output weight，右邊的線會變粗 | 同上 |
| 08 用 list 管理，1 顆 | 顆數不夠，只貼得準一小段 | `26_08_n_neurons` |
| 08 用 list 管理，4 顆 | 程式一樣，只改顆數；同一邊的兩顆分著做 | 同上 |
| 09 sin，4 顆，折點平均放 | 折點一開始就放得不錯，固定不動也學得會 | `26_09_sin` |
| 09 sin，4 顆，折點擠在左邊 | 折點固定時學不會；第 1000 個 epoch 之後折點也學，n4 的折點移到右邊。最下面有講解 | 同上 |
| 09 sin，16 顆，折點平均放 | 折越多越像曲線 | 同上 |
| 10 過擬合，4 顆 | 折點少，不太會把雜訊背起來，但也沒那麼準 | `26_10_overfitting` |
| 10 過擬合，16 顆 | 訓練 MSE 一路下降，驗證 MSE 先降後升；最下面有講解 | 同上 |
| 11 W 形，一層 seed 134 | 一層 4 顆也學得會 W，跟兩層的對照著看 | `26_11_two_layers_w` |
| 11 W 形，兩層 seed 25 | 起點不好，第一層兩顆折在同一個地方，所以只學會半個 W | 同上 |
| 11 W 形，兩層 seed 132 | 第二層把第一層折好的形狀再折一次 | 同上 |
| 12 PyTorch 版倒 V | 畫面跟 07 一樣，gradient 改由 PyTorch 自動算；最下面有講解 | `26_12_pytorch` |
| 13 會不會及格 | ŷ 變成機率，線變成 S 形；虛線是機率剛好 50% 的分界 | `26_13_pass_or_fail` |

每題的重點寫在網頁右圖的公式下面，有些練習最下面還有較長的說明（預設展開，點標題可以收起來）。滑鼠指到表格或圖上的某個 x，就會看到那一筆從左算到右的過程。

### 打不開的時候

| 狀況 | 原因與做法 |
| :-- | :-- |
| 畫面停在「載入中」 | 瀏覽器混用了新舊 JS。用上面的 `serve.py` 開就不會發生；之前用別的方式開過的話，按一次 `Cmd+Shift+R`（Windows 按 `Ctrl+Shift+R`） |
| `serve.py` 說 port 8000 已經有 server 在跑 | 先到開它的終端機按 `Ctrl+C`，再執行一次 |
| 直接點兩下 `index.html`，畫面停在「載入中」 | 瀏覽器不允許這樣讀取 JS 和 JSON。要用上面的指令打開 |
| 沒有網路 | 網頁要上網下載 D3，連上網路再試 |

## 資料怎麼流動

```
training/26_06_abs_bowl/main.py ──訓練並記下參數──▶ data/abs_bowl.json ──讀取──▶ 網頁
```

JSON 的欄位與範例寫在 [data/README.md](data/README.md)。

每題一個資料夾，裡面的 `main.py` 就是那題的練習。執行它會照常訓練，同時用 `training/training_recorder.py` 存 JSON。

## 加一個新練習

1. 在訓練程式開頭（例：`0_clean/main.py`）加這幾行，就能用 `TrainingRecorder`：

   ```python
   import sys
   from pathlib import Path
   sys.path.append(str(Path(__file__).resolve().parents[1] / "a_js_nn_replay" / "training"))
   from training_recorder import TrainingRecorder
   ```

   練習存成 `training/26_xx_topic/` 快照後，`main.py` 離 `training/` 變近了，第三行要改成：

   ```python
   sys.path.append(str(Path(__file__).resolve().parents[1]))
   ```

2. 訓練時呼叫 `record()`，最後呼叫 `save("名稱")`。照著最像的那題抄：沒有 ReLU 看 `26_01_solve2x`，有 ReLU 看 `26_06_abs_bowl`，有學 output weight 看 `26_07_abs_down`，用 PyTorch 看 `26_12_pytorch`，猜機率看 `26_13_pass_or_fail`。
   記錯的話 `record()` 會直接報錯，告訴你是第幾個 epoch。例如把 n1 的 bias 寫成 n2 的，MSE 就會對不上。

3. 標題前面要加編號，例如 `"07 倒 V"`，選單才會排在對的位置。
4. 重新整理網頁，從「練習」選單選它。

JS 不用改，選單也會自動更新。

## 想改什麼，看哪個檔

| 想改什麼 | 看哪裡 |
| :-- | :-- |
| 顏色、字級、版面 | `style.css` |
| 模型算式（例：換掉 ReLU） | `js/model.js` |
| 送進模型的輸入、橫軸代表什麼 | `js/inputs.js` |
| 控制列：播放、時間軸 | `index.html` 與 `js/views/controls_view.js` |
| 左圖上方的表格：x、y（真實答案）、ŷ（模型預測） | `js/views/samples_view.js` |
| 左圖：每顆 neuron | `js/views/network_view.js` |
| 右圖標題：Σ 的公式 | `js/views/formula_view.js` |
| 右圖：predict 與訓練資料 | `js/views/output_view.js` |
| 中間的算式 | `js/views/readout_view.js` |
| 下圖：誤差（MSE 或 cross entropy） | `js/views/loss_view.js` |
| 圖例 | `index.html` 與 `js/views/legend_view.js` |
| 最下面的說明：內容 | 各題的資料夾，例：`training/26_09_sin/notes.py` |
| 最下面的說明：怎麼畫 | `js/notes.js` |
| 播放速度 | `index.html` 的 `<select id="speed">` |
| 加一張新的圖 | 在 `js/views/` 寫一個 view，再放進 `js/main.js` 的 `views` |

使用者操作時，`main.js` 會更新 `state`，再叫每個 view 重畫。view 之間不互相呼叫。

## 重新產生資料

執行那一題的 `main.py` 就會重新產生。有些題目會跳出訓練圖的視窗，看完關掉就好。

```bash
uv run a_js_nn_replay/training/26_06_abs_bowl/main.py
uv run a_js_nn_replay/training/26_04_polynomial/main.py 0.02    # 後面放想試的 step size，不寫就是 0.05515
uv run a_js_nn_replay/training/26_07plus_freefall/main.py 3       # 後面放想試的 seed，不寫就是 8
uv run a_js_nn_replay/training/26_08_n_neurons/main.py 8          # 後面放想要幾顆，不寫就是 4
uv run a_js_nn_replay/training/26_09_sin/main.py 4 left           # 幾顆、折點放哪（even 平均、left 擠在左邊）
uv run a_js_nn_replay/training/26_10_overfitting/main.py 16       # 後面放幾顆
uv run a_js_nn_replay/training/26_11_two_layers_w/main.py 2+2 132 25     # 2+2 = 兩層各 2 顆，後面放 seed
uv run a_js_nn_replay/training/26_11_two_layers_w/main.py 4 134          # 4 = 一層 4 顆
```

給 `TrainingRecorder` 傳 `validation=驗證資料`，網頁就會多畫一條驗證 MSE，右圖也會用空心圈畫出驗證資料。完整例子看 `26_10_overfitting`。

一層超過 4 顆時，左圖會拉到一個畫面高，算式和誤差圖移到右圖下面。滑鼠指著哪一顆，左圖右下角就寫它的折點。

想知道某種形狀的網路容不容易學會 W，用這支統計（約 5 秒）：

```bash
uv run a_js_nn_replay/training/26_11_two_layers_w/count_w_seeds.py 3 4 8 2+2
```
