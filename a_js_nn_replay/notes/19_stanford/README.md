# 恐龍實驗室 · 第一章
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
