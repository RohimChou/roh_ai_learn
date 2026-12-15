# 神經網路練習計畫

更新：2026-12-16。每次增加一個主要概念，先用能手算的小問題驗證，再擴大規模。05 是兩顆 abs、06 是四顆碗、07 是 output weight。

## 已走過的主線

每題一個資料夾，都放在 `a_js_nn_replay/training/`。執行裡面的 `main.py` 會訓練，也會產生網頁重播用的 JSON。

| 階段 | 內容 | 現況 |
| :-- | :-- | :-- |
| 01 | `2x`：neuron 與學習迴圈 | `26_01_solve2x` 與筆記 |
| 02 | `2a+3b+4`：多輸入與 bias | `26_02_two_inputs` 與筆記 |
| 03 | `x²`：直線限制與 feature | `26_03_x_squared` 與筆記 |
| 04 | 多項式迴歸 | `26_04_polynomial` 與筆記；部分延伸題未勾完 |
| 05 | abs：兩顆 ReLU 拼出 V | `26_05_abs`，程式取自 wiki `05 _ y = abs(x) — 兩顆一起折` 的教學版 |
| 06 | 四顆 ReLU 的碗 + output bias | 已保存 `26_06_abs_bowl`，仍有殘差；活動 `0_clean/main.py` 目前為 `Hello World` |

`2x+3` 的 bias 已在後續題使用，不另重做。N 輸入的收納需求延到 N 顆 hidden。舊 sin 暫停紀錄是背景，目前沒有對應程式與筆記可直接接續。

## 看圖的工具

`a_js_nn_replay/` 可以把訓練過程重播成網頁：每顆 neuron 折成什麼形狀、誰死掉、ŷ 怎麼加出來。打開方式看它的 README。

01～12 都有，另外有一題選看的：自由落體（`26_07plus_freefall`）。選單照學習順序排，之後的題目做完再加進去。它只拿來看，**看過重播不算完成練習**。

## 接下來的順序

| 順序 | 練習 | 新觀念 | 完成證據 |
| :-- | :-- | :-- | :-- |
| 07A（跳過） | 固定 `relu(x),relu(-x)`，學 `-abs(x)` | output weight 可以為負 | weight 約 -1，內插最大誤差 < 0.05 |
| 07B（已寫好） | 同一倒 V，放開 hidden，`26_07_abs_down` | chain rule 多乘 output weight | 手算與七參數有限差分吻合，內插達標 |
| 08（已寫好） | 同一題改為 N 顆，`26_08_n_neurons` | list / array 管理參數 | 兩顆時 forward 與單步更新一致；換數量不用複製更新式 |
| 09（已寫好） | `26_09_sin`，sin：固定折點 → 學折點 | 從手設 feature 到學 feature | 比較直線與折線的 validation MSE，分開看外推 |
| 10（已寫好） | 少量帶雜訊的 sin，`26_10_overfitting` | 過擬合、validation、early stopping | train/validation 曲線與未調參的 test 結果 |
| 11（已寫好） | 兩層 ReLU 學 W：`||x|-1|`，`26_11_two_layers_w` | 第二層拿第一層折好的形狀再折一次 | 手算與有限差分吻合；指得出哪一折是第二層自己折的 |
| 12（已寫好） | 手寫版對照 PyTorch，`26_12_pytorch` | tensor 與 autograd | 同資料、同參數的 forward / gradient 吻合 |
| 13 | 二元分類 → XOR | sigmoid、cross entropy、決策邊界 | 先解線性可分題，再用 hidden 解 XOR，畫平面輸出 |

13 以後的階段均為待做。2026-12-16 起，練習由 AI 直接寫在 `a_js_nn_replay/training/26_xx_topic/` 並驗證，使用者讀程式和看重播；`0_clean` 留給使用者自己練習。每篇練習筆記末尾附完整 source 或實際入口與支援檔路徑，並隨歸檔更新。此流程不套用到其他學習主題。

## 練倒 V：拆開新增概念

### 固定 hidden，只學 output（07A，2026-12-16 使用者決定跳過）

跳過的理由：它跟 04 是同一件事，形狀先固定好，只學每個形狀要乘多少。

- 訓練 `x=-3..3`、間隔 0.5，答案 `-abs(x)`。
- hidden 固定 `relu(x),relu(-x)`，兩個 output weight 與 bias 從 0 開始。
- step size 先試 0.01、1000 epoch；每 epoch 結束以同一組參數重算 MSE。
- 驗證 `-2.75,-1.25,0.25,2.25`，最大絕對誤差 < 0.05；外推 `-5,5` 另記。
- 這相當於線性迴歸換 feature，先看負權重如何把 V 翻轉。

### 放開 hidden，驗算責任

- hidden weight `1,-1`、hidden bias `0,0`、output weight `-0.5,-0.5`、output bias `0`。先用接近解的起點排除初始化干擾，再試其他起點。
- forward → 算全部梯度 → 更新全部參數；hidden gradient 必須乘更新前的 output weight。
- 單筆 loss 用 `0.5*(predict-answer)**2`。七參數中心差分 epsilon `1e-5`，避開 ReLU 折點，導數絕對差先要求 < `1e-5`。
- 詳細推導在 wiki `07 output weight — 讓折線能加也能減`。

## 管理 N 顆：只改收納方式

保持兩顆、同初值、同資料順序，把 hidden weights、hidden biases、output weights 改成 list / array。比對 forward 與單筆更新誤差 < `1e-10`，再試四顆。

此時不一起換目標、optimizer 或初始化，方便定位差異。先會用迴圈，再考慮矩陣化，不急著寫通用框架。

## 擬合 sin：先固定折點，再學折點

1. 用 `np.linspace(-np.pi,np.pi,41)` 訓練，40 個相鄰中點作 validation。
2. 先 fit 直線，記錄 validation MSE 作基準。
3. 用 8 顆向右開的 ReLU，折點 `np.linspace(-np.pi,np.pi,8,endpoint=False)`；hidden weight=1、hidden bias=-折點，只學 output weight 與 bias。左端折點提供區間的基礎斜率。
4. 放開 hidden，接續上述參數，維持同資料與評估；先確認能繼續降低誤差，再另做初始化實驗。
5. 比較 4、8、16 顆；隨機初始化另外跑 seeds `0..4`，記錄每組與中位數，不只展示最佳一次。
6. 教學目標先設 validation MSE < 0.01，且低於直線基準；未達標先查梯度，再一次改一個設定。
7. 獨立觀察 `[-2pi,2pi]` 外推：有限顆 ReLU 離開最外側折點後是直線，沒有內建週期性。

這裡先不增加 hidden layer 深度。帶正負 output weight 的折線已能表示上彎與下彎。

## 觀察過擬合

固定 seed，建立 21 個 `[-pi,pi]` 訓練點，答案加標準差 0.1 的常態雜訊。validation 用另一批區間內點；這個合成題可用無雜訊 sin 當驗證答案，觀察是否學到真曲線。

比較 4 與 32 顆、短與長訓練，畫 train/validation loss。保存 validation 最佳參數，另留獨立 test 點，只在選定設定後評估。若沒有出現過擬合，就如實記錄，不強迫符合故事。

## 兩層 ReLU：折好的形狀再折一次（11，原本編號 10+）

狀態：2026-12-16 看過重播，尚未手寫。先做完 08（會用 list 管理 N 顆）再來。

1. 先代入精確參數，確認兩層各 2 顆畫得出 W：
   - 第一層 `n1=relu(x)`、`n2=relu(-x)`，加起來就是 V。
   - 第二層 `m1=relu(n1+n2-1)`、`m2=relu(-n1-n2+1)`。
   - `ŷ=m1+m2`，也就是 `|V-1|`。
2. 從接近精確解的起點開始訓練，驗算 backprop。第一層的責任要把**每一條**連到第二層的線加起來。
3. 最後才換成隨機起點。2+2 顆很看運氣：`random.uniform(-1,1)` 起點、step size 0.03、2000 epoch，seed 0–149 只有 132 的 MSE 低於 0.001。
4. 同一題改成一層 4 顆，比較看看。W 不一定要兩層：同樣條件下一層 4 顆有 14/150 個 seed 學會，一層 8 顆有 114/150。多一層的好處要到折點很多時才明顯。

參考程式：`a_js_nn_replay/training/26_11_two_layers_w/main.py`（backprop 已用有限差分驗過）。想自己推導的話，先不要看。

## 後續方向

PyTorch 階段再確認官方安裝方式與 API，不在這裡綁定版本。分類階段另外推導 sigmoid、cross entropy 與數值穩定性。

基礎完成後依興趣分支：

- 強化學習：小型環境 → Q-table → 探索 → 函數近似。
- 語言模型：token → embedding → next-token prediction → attention。

強化學習不是 LLM 的必要先修。現在不必展開遠期課程。

## 每階的紀錄與判斷

記錄目標、模型、資料範圍、初值 / seed、資料順序、更新方式、step size、epoch、train / validation 指標與失敗解釋。上述門檻是教學設定，不是跨任務標準。

loss 卡住不一定是 local minimum；加顆數與 random init 不保證收斂。線性最小平方的參數唯一性需要資料矩陣滿秩；步長穩定性受整組 feature 尺度與相關性影響，並非各 feature 有獨立發散點。

最佳化與泛化的區別參考作者教材：[Deep Learning, Chapter 8](https://www.deeplearningbook.org/contents/optimization.html)。本計畫順序與門檻是依本專案進度設計。
