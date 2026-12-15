"""網頁最下面的說明。獨立放一個檔, main.py 才不會太長

速度是在 Apple 晶片的 Mac 上量的, 換電腦數字會不同, 但誰快誰慢的趨勢一樣
"""

NOTES = [
    {
        "title": "loss.backward() 做了什麼？",
        "body": [
            "拿 x = 2 這一筆，用起始值來看。答案是 −2。先往前算，PyTorch 會把每一步記下來：",
            {
                "header": ["往前算", "結果"],
                "rows": [
                    ["n1 = relu(1 × 2 + 0)", "2"],
                    ["ŷ = n1 × (−0.5)", "−1"],
                    ["loss = 0.5 × (ŷ − 答案)²", "0.5"],
                ],
            },
            "呼叫 backward() 之後，它照著剛才的步驟倒著走，算出每個參數的 gradient，存在參數的 .grad 裡：",
            {
                "header": ["往回算", "怎麼來的", "結果"],
                "rows": [
                    ["ŷ 的 gradient", "ŷ − 答案", "1"],
                    ["out1 的 gradient", "1 × n1", "2"],
                    ["n1 的 gradient", "1 × out1", "−0.5"],
                    ["n1 的 weight 的 gradient", "−0.5 × x", "−1"],
                ],
            },
            "這跟 07 的 gradients() 算的完全一樣，只是公式不用自己推。兩邊各更新 2600 次，最大差距是 0.000000000000006，只是小數計算的誤差。",
        ],
    },
    {
        "title": "訓練那 5 行，少一行會怎樣？",
        "body": [
            {
                "code": "predict = network(torch.tensor([ans.key]))\n"
                        "loss = 0.5 * (predict - ans.val) ** 2\n"
                        "optimizer.zero_grad()\n"
                        "loss.backward()\n"
                        "optimizer.step()",
            },
            "最常忘的是 zero_grad()。backward() 會把新的 gradient 加到舊的上面，不會蓋掉。忘了清，每一筆都會帶著前面所有筆的份一起修，馬上就發散：",
            {
                "header": ["MSE", "第 1 個 epoch", "第 2 個 epoch", "第 5 個 epoch"],
                "rows": [["有清", "0.022", "0.019", "0.006"], ["忘了清", "1.85", "28.8", "NaN（發散）"]],
            },
            "loss 前面的 0.5 也會影響結果。不乘的話，gradient 會變成兩倍，等於 step size 從 0.05 變成 0.1。",
        ],
    },
    {
        "title": "用 PyTorch 比較快嗎？",
        "body": [
            "網路小的時候反而慢很多。下面是更新一次要花的時間：",
            {
                "header": ["顆數", "手寫（08）", "PyTorch"],
                "rows": [
                    ["2 顆", "0.7 微秒", "44 微秒，慢 60 倍"],
                    ["100 顆", "16 微秒", "45 微秒"],
                    ["1000 顆", "155 微秒", "46 微秒，快 3 倍"],
                    ["10000 顆", "1520 微秒", "119 微秒，快 13 倍"],
                ],
            },
            "PyTorch 每次都要先花一段固定的時間做準備，網路小就不划算。顆數多時，它一次算一整層，手寫的迴圈只能一顆一顆算，差距就出來了。",
            "另一個好處是改網路很容易。W 形要兩層，手寫版的 backprop 得重新推；PyTorch 只要多寫一組 Linear 和 ReLU，訓練那 5 行完全不用改：",
            {
                "code": "network = nn.Sequential(\n"
                        "    nn.Linear(1, 2), nn.ReLU(),\n"
                        "    nn.Linear(2, 2), nn.ReLU(),   # 多這一行就是兩層\n"
                        "    nn.Linear(2, 1),\n"
                        ")",
            },
        ],
    },
]
