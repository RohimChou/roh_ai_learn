# 訓練過程重播

把 Python 訓練途中的參數存下來，用網頁重播。訓練重播會播放存好的結果。第 07 題另提供單筆試算，網頁不會改寫訓練紀錄。

重播器支援三種練習。

- 一個輸入 x → 幾層 ReLU → 加總（幾層、幾顆都可以）
- 沒有 ReLU，輸入直接加總。這種可以有好幾個輸入，也可以先把 x 平方再送進去
- 兩個輸入可以接隱藏層（hidden layer），再由模型預測二元分類（binary classification）的機率。

## 打開網頁

```bash
python3 a_js_nn_replay/serve.py
```

瀏覽器打開 <http://localhost:8000>，會先看到首頁：

| 頁面 | 網址 | 做什麼 |
| :-- | :-- | :-- |
| 首頁 | `/` | 列出每一題，點進它的重播、單筆學習或筆記 |
| 重播 | `/replay.html?data=練習名稱` | 看模型怎麼訓練 |
| 強化學習 | `/bandit.html` | 你可以比較三種策略如何選台。 |
| 筆記 | `/notes/<檔名>.html` | 首頁在各題旁列出筆記標題，點選後就能閱讀文章。 |

在重播頁，也可以用右上角的「練習」選單切換。選單照學習順序排，編號跟 `EXERCISES.md` 一樣，`+` 是選看的：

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
| 07 倒 V，2 顆 ReLU | [反向傳播（Backpropagation）教學](http://localhost:8000/replay.html?data=abs_down&mode=learn)逐步示範模型如何更新七個參數 | `26_07_abs_down` |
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
| 14 互斥或（Exclusive OR，XOR） | [單顆神經元](http://localhost:8000/replay.html?data=xor_linear)無法分開兩組對角，[加上隱藏層的模型](http://localhost:8000/replay.html?data=xor_hidden)能把四筆都分對。 | `26_14_xor` |

第 14 題的右圖用橫軸表示 a，縱軸表示 b。橘色表示模型傾向猜 0，藍色表示模型傾向猜 1，虛線標出 50% 的分界。滑鼠移到圓圈時，左圖會顯示該筆的計算過程。

每題的重點寫在網頁右圖的公式下面，有些練習最下面還有較長的說明（預設展開，點標題可以收起來）。滑鼠指到表格或圖上的某個 x，就會看到那一筆從左算到右的過程。

### 第 07 題如何看反向傳播（backpropagation）
開啟[單筆學習](http://localhost:8000/replay.html?data=abs_down&mode=learn)，或在選單選「07 倒 V【反向傳播教學 · Backpropagation】」後按「單筆學習 · 反向傳播教學」。每次試算都從初始參數或你拖動後的值開始，與重播進度無關。

1. 保留 `x = 2`，按「下一步」看前向傳播（forward pass）。模型預測 −1，正解是 −2。
2. 走到第 4、5 步，兩條路徑都收到 −0.5 的梯度（gradient），但第二顆整流線性單元（Rectified Linear Unit, ReLU）擋住了梯度。
3. 走到第 6 步，第一條路徑把 −0.5 乘上輸入 2，得到權重（weight）`a` 的梯度 −1。第 7 步會把 `a` 從 1 調到 1.05。
4. 按「重置初始值」，拖動 `a`，觀察單筆損失（loss）如何改變。再選 `x = -2`，看看哪一條路徑會放行梯度。

單筆試算採用 Python 的 `gradients()` 所對應的損失 ½(ŷ − y)²。重播顯示整批資料的均方誤差（Mean Squared Error, MSE），兩者的數值會不同。

### 第 15 題如何比較三種策略

開始前請先讀[強化學習前導課](http://localhost:8000/notes/15_reinforcement_learning.html)。你從練習頁點開前導課後，可以按瀏覽器的「上一頁」接續原本的進度。

1. 你開啟[AI 學習](http://localhost:8000/bandit.html)後，可以按「下一步」看人工智慧（Artificial Intelligence，AI）選台的原因，以及獎勵（reward）如何改變估計值。
2. 你可以把探索率（exploration rate）ε 拉到 0%。此時 ε 貪婪策略（Epsilon-Greedy）和貪婪策略（Greedy）會做出相同選擇。
3. 你勾選「第 51 次交換機率」後，可以切換「100 場平均」觀察後半場得分。三種策略在每場的同一步選同一台都會得到相同結果。
4. 「AI 展示」會採用訓練後實測中獎率最高的機台，並在另一批抽獎結果上固定選它 100 次。

這題由 `js/bandit/model.js` 即時計算。Python 入口是 `training/26_15_bandit/main.py`，同目錄的 `check_results.py` 使用 Node.js 比對兩版結果。

### 第 15+ 題如何比較兩種估計方法

開始前請先讀[機台變了，舊紀錄還能信多少？](http://localhost:8000/notes/15plus_memory.html)。[讓 AI 學會忘記](http://localhost:8000/bandit-memory.html)先用同一串結果比較樣本平均（sample average）和固定步長（constant step size），再讓兩個模型各自選台。你可以調整 α，觀察第 51 次交換中獎率後的平均得分。

網頁的 `js/bandit/memory.js` 沿用第 15 題的 `model.js`。Python 入口是 `training/26_15plus_memory/main.py`，同目錄的 `check_results.py` 會核對兩版的訓練與展示結果。

### 第 16A 題如何比較共用與分房紀錄

請先讀[換房間的前導筆記](http://localhost:8000/notes/16a_rooms.html)，再看[第 16 場第 15 次](http://localhost:8000/bandit-rooms.html?mode=learn&example=15)。甲共用一列，乙依房間分成兩列。切換「選台前」和「拉完後」，就能看到這次只更新哪一格。

網頁用 `js/bandit/rooms-model.js` 計算，`js/bandit/rooms.js` 負責操作和重播。Python 入口是 `training/26_16a_rooms/main.py`，同目錄的 `check_results.py` 會逐格比對訓練和展示。

### 第 16B 題如何觀察延遲獎勵（delayed reward）

請先讀[前導筆記](http://localhost:8000/notes/16b_treasure.html)，再開[走三步才拿到寶藏](http://localhost:8000/treasure.html)。按「看第二局第二步」並切換甲、乙。兩者都拿到 0 分，乙會把第三格的 10 分折算成第二格的 9 分。

`training/26_16b_treasure/main.py` 產生同目錄的 `replay.json`，`check_results.py` 核對每一步的數值。網頁用 `js/bandit/treasure.js` 讀取紀錄並重播。

### 第 18A 題如何觀察距離切得粗和細的差別

請先讀[前導筆記](http://localhost:8000/notes/18a_jump.html)，再開[用 Q 表玩跳過障礙](http://localhost:8000/jump.html)。障礙物從 5 到 6 公尺之間的隨機距離靠近，恐龍在 1.5 到 2.5 公尺之間起跳才跳得過。甲每 1 公尺切一段，乙每 0.5 公尺切一段，兩台機器人各練習 300 局。選甲並按右邊的「看第一次太早跳」，可以看到甲在「2 到 3 公尺」這一列第 1 局跳過、第 4 局撞上。切到「AI 展示」可以看兩台機器人遇到同樣的 1000 個起始距離各跳過幾局，以及每 1 公分切一段的丙要練習幾局才學會。

`training/26_18a_jump/main.py` 產生同目錄的 `replay.json`，`check_results.py` 核對每一步，並換 200 個亂數種子確認結果。網頁用 `js/bandit/jump.js` 讀取紀錄並重播。

### 第 18B 題如何觀察神經網路取代分數表

請先讀[前導筆記](http://localhost:8000/notes/18b_jump_network.html)，再開[讓神經網路取代 Q 表](http://localhost:8000/jump-net.html)。遊戲和第 18A 題相同，機器人改把距離丟進神經網路，網路吐出「繼續跑」和「跳」各值幾分。丁讓網路照抄第 18A 題乙的分數表。戊讓網路自己玩 300 局，每次只看剛走的那一步。己也自己玩 300 局，但是把走過的每一步存起來，每次抽 5 筆一起看。庚和己一樣，只是先存夠 40 筆才開始調整網路。選丁並按「播放」，可以看兩條曲線慢慢貼近虛線的階梯。選戊並按一次「下一步」，算式下面的小表會列出戊只到過 5.23 公尺，4.73 和 5.73 公尺的分數也跟著變。選己並按 5 次「下一步」，算式下面的表會列出己這次抽到的 5 筆經驗和各自的目標。選庚並按「下一步」，可以看庚前 39 步只存不學。切到「AI 展示」可以看丁跳過 1000 局、戊跳過 876 局、己跳過 913 局、庚跳過 1000 局，以及戊、己、庚每練習 10 局測試一次的成績畫成的三條線。

`training/26_18b_jump_network/main.py` 用 PyTorch 訓練並產生同目錄的 `replay.json`，請用 `uv run` 執行。它會讀取 `training/26_18a_jump/replay.json` 裡乙的分數表。`check_results.py` 核對每一步和筆記引用的數字。網頁用 `js/bandit/jump-net.js` 讀取紀錄並重播。

### 第 17 題如何觀察冰面打滑

請先讀[前導筆記](http://localhost:8000/notes/17_ice.html)，再開[懸崖邊的冰地](http://localhost:8000/ice.html)。甲在不滑的地面練習 500 局，乙在有 30% 機率滑倒的冰面練習 500 局。選乙並按右邊的跳轉按鈕，可以依序看第一次掉下懸崖、第一次滑倒、第一次拿到寶藏和第一次滑下懸崖。右邊的小圖畫出同一格每次更新後的分數。「AI 展示」把兩張表都放到冰面上，甲走近路，1000 局掉下懸崖 301 局；乙繞遠路，掉下 98 局。

`training/26_17_ice/main.py` 產生同目錄的 `replay.json`，`check_results.py` 核對每一步，並換 200 個亂數種子統計結果。網頁用 `js/bandit/ice.js` 讀取紀錄並重播。

### 第 16C 題如何觀察機器人選路

請先讀[前導筆記](http://localhost:8000/notes/16c_fork.html)，再開[岔路上選寶藏](http://localhost:8000/treasure-fork.html)。機器人往右三步依序拿 1 分、2 分、10 分。選乙並連按右邊的跳轉按鈕，可以依序看表格改變的七步。乙往右走三趟，把「起點往右」依序改成 1 分、2.8 分、10.9 分，從第 17 局起自己選往右，整局實拿 13 分。甲也走到三次大寶藏，「起點往右」只記著 1 分，展示時仍然往上拿 4 分。

`training/26_16c_fork/main.py` 產生同目錄的 `replay.json`，`check_results.py` 核對每一步的選擇理由和表格。網頁用 `js/bandit/fork.js` 讀取紀錄並重播。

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

## 加一篇筆記

1. 複製 `notes/07_activation.html`，檔名取 `<練習編號>_<主題>.html`，再改內容。
2. 在 `notes/index.json` 加一筆。`lesson` 填練習編號（例：`"07"`），首頁那一題就會多一顆「筆記」按鈕。

## 想改什麼，看哪個檔

| 想改什麼 | 看哪裡 |
| :-- | :-- |
| 顏色、字級、版面 | `style.css` |
| 模型算式（例：換掉 ReLU） | `js/model.js` |
| 送進模型的輸入、橫軸代表什麼 | `js/inputs.js` |
| 首頁：題目清單、還沒做的題目 | `index.html`、`home.css` 與 `js/home.js` |
| 控制列：播放、時間軸 | `replay.html` 與 `js/views/controls_view.js` |
| 左圖上方的表格：x、y（真實答案）、ŷ（模型預測） | `js/views/samples_view.js` |
| 左圖：每顆 neuron | `js/views/network_view.js` |
| 右圖標題：Σ 的公式 | `js/views/formula_view.js` |
| 右圖：predict 與訓練資料 | `js/views/output_view.js` |
| 中間的算式 | `js/views/readout_view.js` |
| 下圖：誤差（MSE 或 cross entropy） | `js/views/loss_view.js` |
| 圖例 | `replay.html` 與 `js/views/legend_view.js` |
| 最下面的說明：內容 | 各題的資料夾，例：`training/26_09_sin/notes.py` |
| 最下面的說明：怎麼畫 | `js/notes.js` |
| 播放速度 | `replay.html` 的 `<select id="speed">` |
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
