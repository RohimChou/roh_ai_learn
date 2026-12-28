# 可以照著做的 AI 專題去哪找？

這份清單整理各校 AI 課程近三年（2024 到 2026 年）公開的學生專題和作業，給之後挑題目用。資料是 2026-12-29 用網路搜尋查的。

**請注意查證程度：** 我只看了搜尋結果的摘要和網址，沒有逐篇打開讀。每一項的「查證程度」欄會寫清楚。挑定題目後，請先打開原文確認。

## 我想做什麼，先看哪一個？

| 我想做的事 | 先看 | 原因 |
| :-- | :-- | :-- |
| 再做一次「遊戲 + 強化學習 + 改一個地方做比較」 | [Stanford CS224R 的遊戲報告](#stanford-cs224r深度強化學習) | 做法和第 19 題的期末報告相同，只是換遊戲 |
| 有人出好題目、給程式骨架，我一題一題填 | [Berkeley CS188 小精靈專題](#berkeley-cs188小精靈專題) | 每一題有自動評分，寫完馬上知道對不對 |
| 從零寫出一個語言模型 | [Stanford CS336](#stanford-cs336從零寫語言模型) | 5 份作業從分詞器寫到訓練，程式骨架都公開 |
| 看別人做了哪些題目，找靈感 | [Stanford CS231n](#stanford-cs231n電腦視覺)、[CS224N](#stanford-cs224n自然語言)、[MIT 6.7960](#mit-67960深度學習) | 每年公開上百篇報告 |
| 接著第 19 題往下做 | [下一步的建議](#下一步的建議) | |

## 官方：有學生專題報告的課

這一類和第 19 題參考的 Stanford 2016 年專題相同：一篇報告做一個題目，沒有標準答案，要自己讀報告、自己重做。

### Stanford CS224R（深度強化學習）

- **有沒有公開：** 有。報告的 PDF 放在 `cs224r.stanford.edu/projects/pdfs/` 底下。
- **查證程度：** 搜尋結果列出下面 8 篇的摘要。搜尋結果沒有在每一篇標出年份，我也沒有找到列出全部報告的清單頁。課程的專題說明寫 2025 年春季的報告在 2025-06-09 繳交。
- **為什麼適合：** 這些題目都是「讓模型學玩一個遊戲」，和第 19 題是同一類。

| 遊戲 | 報告做了什麼（依搜尋摘要） | 和第 19 題比 |
| :-- | :-- | :-- |
| 2048 | 改了輸入的表示方式和獎勵，再用深度 Q 學習訓練。結論是模型還是玩不好 | 最接近。「模型玩不好」可以當成「我們能不能改善」的題目 |
| 超級瑪利歐 | 讓模型看畫面、用完整的按鍵組合，比較幾種強化學習方法 | 要讀畫面，比第 19 題難一級 |
| 五子棋（SigmaGo） | 模型自己和自己下棋，用蒙地卡羅樹搜尋帶著學，做法參考 AlphaGo Zero | 兩人對弈，要學新的搜尋方法 |
| Choko（5 × 5 棋盤遊戲） | 先用 PPO 和 DQN 訓練，再把訓練好的網路接上樹搜尋 | 同上，棋盤比較小 |
| 德州撲克的變體（OFC Pineapple） | 比較蒙地卡羅樹搜尋、Q 學習、DQN、PPO，對手是隨機出牌的程式 | 有看不到的牌，要處理不確定 |
| 任天堂明星大亂鬥 Melee | 先讓模型模仿真人的對戰紀錄，再用強化學習微調 | 需要大量對戰紀錄，資料和算力門檻高 |
| 空洞騎士（打王） | 只用 CPU、即時讀畫面訓練模型打王 | 要接真的遊戲，環境最難架 |
| 從畫面玩遊戲 | 結合畫面、聲音和強化學習 | 搜尋摘要沒有寫是哪個遊戲 |

連結：
- [任天堂明星大亂鬥那一篇](https://cs224r.stanford.edu/projects/pdfs/cs224r_final_report_2025%20(1)1.pdf)
- [Choko 那一篇](https://cs224r.stanford.edu/projects/pdfs/ChokoZero.pdf)
- [專題說明（自選題目）](https://cs224r.stanford.edu/material/CS224R_Custom_Project_Guidelines.pdf)
- 其他幾篇的網址檔名是 `CS_224R_Final_Project_Report.pdf` 這一類，看不出內容。要讀時請到 `cs224r.stanford.edu` 找專題頁，或用遊戲名稱加「CS224R」搜尋。

### Stanford CS231n（電腦視覺）

- **有沒有公開：** 有。[2025 年報告清單](https://cs231n.stanford.edu/2025/reports.html)、[2024 年報告清單](https://cs231n.stanford.edu/2024/reports.html)。
- **查證程度：** 兩個網址都出現在搜尋結果。2025 年那一頁的摘要看得到題目；2024 年那一頁只看到網址，沒看到內容。
- **題目類型：** 影像辨識、從照片重建 3D 模型、物理實驗的訊號辨識。

### Stanford CS224N（自然語言）

- **有沒有公開：** 有。[專題頁](https://web.stanford.edu/class/cs224n/project.html)列出 2024 年春季的自選專題和得獎名單。
- **查證程度：** 搜尋摘要看得到幾個題目。另一個[封存頁](https://web.stanford.edu/class/archive/cs/cs224n/cs224n.1264/project.html)有更長的清單，摘要沒有寫是哪一年。
- **題目類型：** 用語言模型分類專利、比較金融領域的模型、多步查詢的摘要、小型語言模型的推理。

### Stanford CS234（強化學習）

- **有沒有公開：** 有 [2024 年春季的專題頁](https://web.stanford.edu/class/cs234/CS234Spr2024/project.html)。
- **查證程度：** 只看到網址，沒有確認頁面上有沒有報告全文。

### MIT 6.7960（深度學習）

- **有沒有公開：** 有。期末專題要寫成部落格文章，往年的文章放在 `deep-learning-mit.github.io/staging/blog`。
- **查證程度：** 部落格的網址來自課程的專題說明，我沒有打開確認裡面是哪幾年的文章。
- **連結：** [期末專題說明](https://ocw.mit.edu/courses/6-7960-deep-learning-fall-2024/pages/final-project/)、[老師建議的題目](https://ocw.mit.edu/courses/6-7960-deep-learning-fall-2024/pages/project-ideas/)。
- **特色：** 題目偏「小型研究」，問的是「為什麼這個方法有效」，文章比一般報告好讀。

### 近三年沒有找到公開報告的課

| 課程 | 查到的狀況 |
| :-- | :-- |
| Stanford CS229（第 19 題參考的那一門） | 2024、2025 年的報告沒有找到。搜尋摘要寫課程文件只給校內人看。2021 年以前的報告仍然公開 |
| Stanford CS230（深度學習） | [公開的清單](https://cs230.stanford.edu/past-projects)只到 2021 年冬季 |

## 官方：有題目和程式骨架、可以照做的課

這一類老師已經出好題目，學生填空。優點是不會卡在「不知道從哪開始」。

### Berkeley CS188（小精靈專題）

- **內容：** 用小精靈遊戲教搜尋、對抗搜尋、強化學習。強化學習那一份要寫價值迭代（value iteration）、Q 學習和近似 Q 學習。
- **有沒有公開：** 有。[專題總覽](https://ai.berkeley.edu/project_overview.html)、[2025 年秋季的專題頁](https://inst.eecs.berkeley.edu/~cs188/fa25/projects)。
- **查證程度：** 搜尋摘要確認 2025 年秋季和 2026 年春季的頁面都在，也確認強化學習專題的題目內容。
- **和我們練習的關係：** 第 15 到 18 題已經做過 Q 表和用神經網路取代 Q 表，這一份可以當成複習。

### Stanford CS336（從零寫語言模型）

- **內容：** 5 份作業，依序是寫 Transformer 語言模型、系統和平行化、規模定律、篩選訓練資料、對齊和推理的強化學習。
- **有沒有公開：** 有。[2025 年春季課程頁](https://cs336.stanford.edu/spring2025)、[作業的 GitHub](https://github.com/stanford-cs336)。
- **查證程度：** 搜尋摘要確認 GitHub 上有 5 份作業的程式庫。作業的名稱來自別人的整理，不是官方頁面。
- **和我們練習的關係：** 課綱第 20 題以後是「語言模型：一次猜一個字」，這門課是同一條路的完整版。

### Harvard CS50 AI

- **內容：** 7 個專題，從搜尋到語言。
- **有沒有公開：** 有。[課程首頁](https://cs50.harvard.edu/ai)。
- **查證程度：** 搜尋結果確認有[踩地雷](https://cs50.harvard.edu/ai/projects/1/minesweeper/)和[拈](https://cs50.harvard.edu/ai/projects/4/nim/)兩個專題頁。「拈是用 Q 學習」來自別人的心得，不是官方說明。其他專題的名稱我沒有確認。

## 社群

| 資源 | 內容 | 查證程度 |
| :-- | :-- | :-- |
| [Hugging Face 深度強化學習課程](https://huggingface.co/learn/deep-rl-course/unit0/introduction) | 免費、沒有期限。每個單元訓練一個會玩遊戲的模型，成績可以上排行榜。第 1 單元是月球登陸 | 搜尋摘要確認課程存在、第 1 單元的內容，也寫課程目前是低度維護 |
| Karpathy 的「Neural Networks: Zero to Hero」影片 | 從零寫神經網路，一路寫到小型 GPT | **沒有查證**，是我的記憶 |

## 下一步的建議

建議先讀 CS224R 的 2048 那一篇，原因有三個：

1. 2048 的規則簡單，自己寫遊戲比恐龍還快。
2. 那一篇用的是深度 Q 學習，第 19 題已經寫過一次。
3. 那一篇的結論是「模型還是玩不好」，留了很大的改善空間，可以照第 19 題的寫法做成「改一個地方，看有沒有變好」。

這三點都是依搜尋摘要推論的。動手前請先打開那一篇報告，確認它實際做了什麼。

## 資料來源

2026-12-29 搜尋到的網址：

- [CS224R 2025 final report](https://cs224r.stanford.edu/projects/pdfs/cs224r_final_report_2025%20(1)1.pdf)
- [CS224R ChokoZero](https://cs224r.stanford.edu/projects/pdfs/ChokoZero.pdf)
- [CS224R Custom Project Guidelines](https://cs224r.stanford.edu/material/CS224R_Custom_Project_Guidelines.pdf)
- [CS231n 2025 reports](https://cs231n.stanford.edu/2025/reports.html)
- [CS231n 2024 reports](https://cs231n.stanford.edu/2024/reports.html)
- [CS224N project page](https://web.stanford.edu/class/cs224n/project.html)
- [CS234 Spring 2024 project](https://web.stanford.edu/class/cs234/CS234Spr2024/project.html)
- [CS229 Fall 2025](https://cs229.stanford.edu/index.html-fall25)
- [CS230 past projects](https://cs230.stanford.edu/past-projects)
- [MIT 6.7960 final project](https://ocw.mit.edu/courses/6-7960-deep-learning-fall-2024/pages/final-project/)
- [MIT 6.7960 project ideas](https://ocw.mit.edu/courses/6-7960-deep-learning-fall-2024/pages/project-ideas/)
- [Berkeley CS188 Pac-Man projects](https://ai.berkeley.edu/project_overview.html)
- [CS188 Fall 2025 projects](https://inst.eecs.berkeley.edu/~cs188/fa25/projects)
- [Stanford CS336 Spring 2025](https://cs336.stanford.edu/spring2025)
- [stanford-cs336 GitHub](https://github.com/stanford-cs336)
- [CS50 AI](https://cs50.harvard.edu/ai)
- [Hugging Face Deep RL Course](https://huggingface.co/learn/deep-rl-course/unit0/introduction)
