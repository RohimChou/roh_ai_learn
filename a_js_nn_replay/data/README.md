# 訓練紀錄 JSON 的格式

Python 訓練完寫出這個檔，網頁讀它來播放。要加新練習、或想自己產生 JSON 的人讀這篇。

一個練習存成一個檔，檔名就是網址的參數：網頁打開 `?data=abs_bowl` 時，會讀取 `data/abs_bowl.json`。

`index.json` 是例外，它是「練習」選單的清單。`TrainingRecorder` 存檔時會自動重寫它，不要手動改。如果你自己新增、刪除或改名 JSON，執行這行就會更新清單：

```bash
uv run a_js_nn_replay/training/training_recorder.py
```

## 範例

一層 2 顆 neuron、3 筆訓練資料、只訓練 1 個 epoch（數字是為了好懂而編的）：

```json
{
    "title": "07 倒 V：y = -|x|",
    "takeaway": "兩顆 ReLU 先拼成 V，再用負的 output weight 翻過來。",
    "notes": [
        {
            "title": "為什麼一定要有負的 output weight？",
            "body": [
                "relu 的輸出不會是負的，全部用正的加起來只能往上彎。",
                { "header": ["output weight", "形狀"], "rows": [["正的", "V"], ["負的", "倒 V"]] }
            ]
        }
    ],
    "samples": [
        { "x": -1, "y": -1 },
        { "x": 0, "y": 0 },
        { "x": 1, "y": -1 }
    ],
    "frames": [
        {
            "epoch": 0,
            "loss": 0.166667,
            "layers": [
                [
                    { "weights": [1], "bias": 0 },
                    { "weights": [-1], "bias": 0 }
                ]
            ],
            "output": { "weights": [-0.5, -0.5], "bias": 0 }
        },
        {
            "epoch": 1,
            "loss": 0,
            "layers": [
                [
                    { "weights": [1], "bias": 0 },
                    { "weights": [-1], "bias": 0 }
                ]
            ],
            "output": { "weights": [-1, -1], "bias": 0 }
        }
    ]
}
```

## 欄位

| 欄位 | 型別 | 意思 |
| :-- | :-- | :-- |
| `title` | 文字 | 練習的名稱，顯示在「練習」選單和瀏覽器分頁。選單照它排序，所以前面要加編號，例：`05 V 形` |
| `takeaway` | 文字 | 這題的重點，顯示在右圖上方，約 70 個字以內。**可以不寫** |
| `notes` | 陣列 | 網頁最下面的說明，一個項目是一則，格式看下面的「說明」。**可以不寫** |
| `inputs` | 文字陣列 | 輸入的名字，有好幾個輸入才要寫，例：`["a", "b"]`。**可以不寫**，不寫就是 `["x"]` |
| `powers` | 整數陣列 | 先把 x 算成幾次方再送進模型，例：`[2, 1]` 代表送進 x² 和 x。**可以不寫**，不寫就是 `[1]` |
| `stepSize` | 數字 | 每次修正的幅度，顯示在網頁上方。**可以不寫**，不寫就不顯示 |
| `outputFunction` | 文字 | 猜機率的練習填 `"sigmoid"`：加總完再過 sigmoid 才是 ŷ，誤差也改用 cross entropy。**可以不寫**，不寫就直接拿加總當 ŷ、誤差用 MSE |
| `samples` | 陣列 | 訓練資料，整段訓練都不變 |
| `samples[].x` | 數字 | 輸入。有好幾個輸入時放陣列，例：`[1, 2]` |
| `samples[].y` | 數字 | 正確答案。`outputFunction` 是 `"sigmoid"` 時只能是 `0` 或 `1` |
| `validation` | 陣列 | 沒拿來訓練的資料，格式同 `samples`。**可以不寫**，不寫就不畫驗證資料的誤差 |
| `frames` | 陣列 | 訓練途中記下的參數，一格就是網頁上的一個畫面 |
| `frames[].epoch` | 整數 | 已經跑完幾個 epoch，`0` 代表訓練前 |
| `frames[].loss` | 數字 | 用這一格的參數算出的 MSE（`"sigmoid"` 的練習是平均的 cross entropy） |
| `frames[].validationLoss` | 數字 | 用這一格的參數、`validation` 的資料算出的誤差。有寫 `validation` 就一定要有 |
| `frames[].layers` | 陣列 | 一層放一個陣列，從靠近 `x` 的那層開始排。兩層就有兩個，沒有 ReLU 的練習就放 `[]` |
| `frames[].layers[][]` | neuron | 那一層的每顆 neuron。畫面上第一層叫 n1、n2，第二層叫 m1、m2 |
| `frames[].output` | neuron | 最後加總的 Σ，它也是一顆 neuron，只是不過 relu |

沒有標「可以不寫」的欄位都必填。

### 說明（`notes`）

| 欄位 | 型別 | 意思 |
| :-- | :-- | :-- |
| `notes[].title` | 文字 | 說明的標題，點它可以把內容收起來或展開 |
| `notes[].body` | 陣列 | 內容，照順序往下排。放文字就是一個段落；放 `{ "header": [...], "rows": [[...], ...] }` 就是一張表格；放 `{ "code": "..." }` 就是一段程式碼，換行寫 `\n` |

**每顆 neuron 都長一樣**，包括 `output`：

| 欄位 | 型別 | 意思 |
| :-- | :-- | :-- |
| `weights` | 數字陣列 | 每個輸入要乘的數。上一層有幾顆就有幾個；第一層的權重數量取決於輸入個數 |
| `bias` | 數字 | 加總完再加的數 |

練習沒有學 output weight 的話，`output.weights` 就都填 `1`。

沒有 ReLU 的例子（04 多項式）。`layers` 是空的，`output.weights` 就是各個輸入要乘的數：

```
"powers": [2, 1],
"frames": [ { "epoch": 120, "loss": 6.735479, "layers": [], "output": { "weights": [2.4753, 1.8512], "bias": 1.1235 } } ]
                                                                                      ↑ x²     ↑ x
```

兩層的例子，只有 `layers` 多一個陣列，而且第二層的 `weights` 變成 2 個（因為第一層有 2 顆）：

```
"layers": [
    [ { "weights": [-0.79], "bias": 0.80 },        { "weights": [1.02], "bias": 1.02 } ],         ← n1、n2
    [ { "weights": [0.86, 1.33], "bias": -0.93 },  { "weights": [-1.34, 0.97], "bias": 0.07 } ]   ← m1、m2
]
```

## 這些數字怎麼變成 ŷ

```
每顆 neuron 的加總 = 每個輸入 × 自己的 weight，加起來，再加 bias
layers 裡的 neuron 再過 relu；output 不用（outputFunction 是 "sigmoid" 時，output 要過 sigmoid）
```

拿範例的 epoch 0 算 `x = 1`：

```
n1 = relu( 1 × 1 + 0) = 1
n2 = relu(-1 × 1 + 0) = 0
ŷ  = -0.5 × 1 + -0.5 × 0 + 0 = -0.5    （答案是 -1，還差 0.5）
```

## 一定要遵守的規則

| 規則 | 沒遵守會怎樣 |
| :-- | :-- |
| 使用隱藏層（hidden layer）時，`powers` 必須是 `[1]`。多輸入接隱藏層時，模型只支援兩個輸入且 `outputFunction` 要填 `"sigmoid"`。 | 記錄器會拒絕其他組合。 |
| `frames` 要照 `epoch` 由小排到大。可以跳著存，例如 0, 1, 2, 10, 20 | 誤差圖會畫亂，點圖也會跳到錯的格 |
| 每一格的層數、每層的 neuron 數量和順序都要一樣 | 網頁會畫錯或壞掉，因為它只看第一格決定要畫幾顆 |
| 數字不能是 `NaN` 或 `Infinity` | 網頁會顯示「載入失敗」。訓練發散時會出現這種值，通常要把 step size 調小 |

用 `TrainingRecorder` 記錄的話，違反上面任何一條都會直接報錯。它也會用記下來的參數重算誤差，跟你傳進來的 `loss` 對不上一樣會報錯。自己手寫 JSON 就沒有這些檢查。

存檔時它會四捨五入：參數留 4 位小數，`loss` 留 6 位。

## 訓練很久時，跳著存

網頁播放時，每一格停留的時間都一樣。訓練 5000 個 epoch 又每個都存的話，用「中」速要播 4 分鐘。

`training/26_07plus_freefall/main.py` 的做法是：前 100 個 epoch 變化最快，每個都存；之後每 10 個存一格。這樣前段會像慢動作，後段自動加快。

## 改格式時要一起改

| 哪一邊 | 檔案 |
| :-- | :-- |
| 寫出 JSON | `training/training_recorder.py` |
| 讀取輸入、決定橫軸 | `js/inputs.js` |
| 讀取參數、計算 predict | `js/model.js` |
| 讀取參數、畫圖 | `js/views/` |
