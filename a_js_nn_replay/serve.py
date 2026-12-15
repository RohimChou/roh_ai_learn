"""打開重播網頁用的 local server

用法: python3 a_js_nn_replay/serve.py, 然後瀏覽器打開 http://localhost:8000

跟 python3 -m http.server 的差別: 會告訴瀏覽器不要留 cache。
不然改完 JS 後, 瀏覽器可能混用新舊檔案, 畫面會停在「載入中」。
"""
import socket
import sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

PORT = 8000


class NoCacheHandler(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")   # 每次都重新拿檔案
        super().end_headers()


def is_port_used():
    """連得上就代表已經有別的 server。不先檢查的話, 兩個可能同時開著, 瀏覽器連到的會是舊的那個"""
    try:
        socket.create_connection(("localhost", PORT), timeout=1).close()
        return True
    except OSError:
        return False


if __name__ == "__main__":
    if is_port_used():
        sys.exit(f"port {PORT} 已經有 server 在跑。先到開它的終端機按 Ctrl+C, 再執行一次。")

    handler = partial(NoCacheHandler, directory=str(Path(__file__).resolve().parent))
    with ThreadingHTTPServer(("localhost", PORT), handler) as server:
        print(f"打開 http://localhost:{PORT} (按 Ctrl+C 結束)")
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            print("\n已關閉")
