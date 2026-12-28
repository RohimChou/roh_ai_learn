# 恐龍實驗室
**第一章**（`index.html`）介紹 Stanford 的專題，並讓讀者親手玩一局。**[第二章](http://localhost:8001/rules.html)**（`rules.html`）讓四條不用訓練的規則各玩 20 關，當成之後神經網路要比的基準（baseline）。**[第三章](http://localhost:8001/network.html)**（`network.html`）是神經網路自己學跳的實驗結果。這份投影片最後要做成 PowerPoint 上台報告。

## 第一章
第一章用五張可垂直捲動的投影片介紹 Stanford 的 [2016 年專題報告](https://cs229.stanford.edu/proj2016/report/KeZhaoWei-AIForChromeOfflineDinosaurGame-report.pdf)。讀者可以在第二張按空白鍵親手玩一局。讀者可以改變第三張的速度，第四張會沿用這個速度。最後一張列出報告表 1 的二十局平均分。

## 如何啟動？
在這個工作樹（Git worktree）的專案根目錄執行以下任一指令，Python 就會在本機提供[第一章](http://localhost:8001/)，讓原本的練習站繼續使用 8000 埠。

完整寫法指定伺服器的位址與投影片目錄。

```bash
python3 -m http.server 8001 --bind 127.0.0.1 --directory a_js_nn_replay/notes/19_stanford
```

Python 內建的 `-b` 和 `-d` 可縮寫相同的選項。

```bash
python3 -m http.server 8001 -b 127.0.0.1 -d a_js_nn_replay/notes/19_stanford
```

## 目前做到哪裡？
第二張的遊戲是我們自己寫的。訓練用的 Python 版在 `a_js_nn_replay/training/26_19_dino/game.py`，同目錄的 `check_results.py` 會讓兩邊各玩 160 局，逐幀比對狀態。第三、四張用示意數字說明起跳時機。第五張採用完整報告的成績，並標示[研究海報](https://cs229.stanford.edu/proj2016/poster/KeZhaoWei-AIForChromeOfflineDinosaurGame-poster.pdf)的差異。本專案尚未訓練模型或執行 20 局測試。後續實驗沿用[第 19 題的實驗規劃](../19_chrome_dino.html)。

- `index.html` 提供五張投影片和原始資料連結。
- `desert.svg` 示意恐龍跳過仙人掌的路徑。
- `slides.css` 排列桌面、手機與列印版面。
- `slides.js` 更新速度示例與目前頁次。
- `game.js` 只放遊戲規則：恐龍怎麼跳、仙人掌怎麼出現、怎麼算撞上和分數。改規則時要連 Python 版一起改。
- `play.js` 把遊戲畫到第二張投影片上，並接收空白鍵和點擊。
- `draw.js` 把遊戲畫到畫布上，試玩和第二章的重播共用。

## 第二章做了什麼？
第二章有三張投影片：重播、成績、門檻。成績和門檻都由 Python 算好存成 `rules.json`，網頁只負責顯示。重播是網頁照同一條規則即時玩一次。

| 規則 | 門檻怎麼來 | 測試關卡 20 關平均 | 過關 |
| :-- | :-- | --: | --: |
| 一落地就跳 | 不用門檻 | 14 分 | 0 關 |
| 不到 200 像素就跳 | 直接沿用 Stanford 報告的數字 | 14.7 分 | 0 關 |
| 不到 130 像素就跳 | 在驗證關卡從 40 個門檻挑出來 | 284.75 分 | 0 關 |
| 剩不到 15 幀就跳 | 在驗證關卡從 40 個門檻挑出來 | 1,658 分 | 20 關 |

- 門檻在第 1 到 20 關（驗證關卡）挑，成績用第 101 到 120 關（測試關卡）算。設計遊戲規則時看過驗證關卡，沒看過測試關卡。
- 改了遊戲規則或實驗設定後，在專案根目錄依序執行下面兩行。第一行重算 `rules.json`，第二行核對 Python、JS 和投影片引用的數字。

```bash
python3 a_js_nn_replay/training/26_19_dino/main.py
python3 a_js_nn_replay/training/26_19_dino/check_results.py
```

- `rules.html` 提供三張投影片。`rules.js` 負責重播、成績表和門檻圖。
- `players.js` 只放規則怎麼決定要不要跳，Python 版是 `training/26_19_dino/main.py` 的 `wants_jump`。
- `rules.json` 是 `main.py` 的輸出，不要手改。

## 第三章做了什麼？
神經網路自己玩遊戲、從得失分學（深度 Q 學習）。甲讀距離、高度、寬度、速度，第 5 格填 0。乙讀同樣 4 個數字，第 5 格填「還剩幾幀會撞到」。第三章有七張投影片：設計、怎麼學、學多快、新速度、換設定、限制、結論。

| 實驗 | 結果 | 結果存在哪 |
| :-- | :-- | :-- |
| 誰學得快（每組 20 次） | 乙平均玩 104,000 幀學會，甲要 183,500 幀，20 次都是乙早。 | `network.json` |
| 沒看過的速度（每組 100 次） | 練習時最快只到每幀 12 像素，考試加到 20。乙平均過 14.67 關、71 次全過；甲平均過 6.37 關、28 次全過。 | `network_speed_more.json`，試跑的 20 次在 `network_speed.json` |
| 換亂選的降法（3 種） | 乙都比較早學會，分別是 20、20、19 次。 | `network.json` |
| 換存的經驗數量（1,000、5,000 筆） | 乙都比較早學會，分別是 19、17 次。只存 1,000 筆時學會後比較不穩。 | `network_memory.json` |

- 「學會」是指每玩 1 萬幀在驗證關卡測一次，第一次 20 關過 18 關。每次訓練玩 40 萬幀，留下驗證成績最好的那一版。
- 兩組學會以後都會忽好忽壞。原本的設定下，學會之後的每次考試，乙有 69% 維持 18 關以上，甲是 53%。
- 訓練要用裝了 PyTorch 的 Python，在專案根目錄執行。後面的名字可以只寫要重跑的實驗。四個全跑大約 15 分鐘。

```bash
python a_js_nn_replay/training/26_19_dino/train.py main memory speed speed_more
```

- `network.html` 提供七張投影片，`network.js` 讀四個 JSON 畫圖、填文字。四個 JSON 都是 `train.py` 的輸出，不要手改。
- `training/26_19_dino/network.py` 是訓練好的網路怎麼玩，不需要 PyTorch。
- `check_results.py` 會核對投影片引用的數字。加上 `--retrain` 會把 `network.json` 的 120 次整個重新訓練再比對，大約 4 分鐘。
