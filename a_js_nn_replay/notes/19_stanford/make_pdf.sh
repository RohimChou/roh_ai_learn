#!/bin/sh
# 把投影片輸出成 PDF，一張投影片一頁（16:9）。先照 README 啟動 8001 埠的伺服器，再執行：sh make_pdf.sh
# 網址的 ?pdf 會讓試玩和重播停在挑好的那一幀。
cd "$(dirname "$0")" || exit 1
profile=$(mktemp -d)    # 用暫時的設定檔開 Chrome，才不會動到平常在用的 Chrome
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --disable-gpu --user-data-dir="$profile" \
    --no-pdf-header-footer --virtual-time-budget=10000 --print-to-pdf="$PWD/deck.pdf" "http://localhost:8001/?pdf" 2>/dev/null
rm -rf "$profile"
ls -l deck.pdf
