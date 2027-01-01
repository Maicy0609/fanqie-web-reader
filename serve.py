#!/usr/bin/env python3
"""本地开发代理：静态前端 + /api 转发后端（注入 token）+ /img 封面代理。
用法：先启动 fqapi-server（--token fqtest --account=off），再 python serve.py
浏览器开 http://127.0.0.1:8901/ 。环境变量 FQ_API / FQ_TOKEN / PORT 可覆盖。"""
import http.server, os, urllib.parse, urllib.request

API = os.environ.get("FQ_API", "http://127.0.0.1:18921")
TOKEN = os.environ.get("FQ_TOKEN", "fqtest")
PORT = int(os.environ.get("PORT", "8901"))
os.chdir(os.path.dirname(os.path.abspath(__file__)))


class H(http.server.SimpleHTTPRequestHandler):
    def do_GET(self):
        try:
            if self.path.startswith("/api/"):
                self._proxy(API + self.path, {"Authorization": f"Bearer {TOKEN}"})
            elif self.path.startswith("/img?"):
                url = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query)["u"][0]
                self._proxy(url, {"User-Agent": "Mozilla/5.0"})
            else:
                super().do_GET()
        except Exception as e:
            self.send_response(502); self.end_headers(); self.wfile.write(str(e).encode())

    def _proxy(self, url, headers):
        with urllib.request.urlopen(urllib.request.Request(url, headers=headers), timeout=30) as r:
            body = r.read()
            self.send_response(r.status)
            self.send_header("Content-Type", r.headers.get("Content-Type", "application/octet-stream"))
            self.send_header("Content-Length", str(len(body)))
            self.end_headers(); self.wfile.write(body)

    def log_message(self, *a):
        pass


if __name__ == "__main__":
    print(f"http://127.0.0.1:{PORT}/  (api -> {API})")
    try:
        http.server.ThreadingHTTPServer(("127.0.0.1", PORT), H).serve_forever()
    except KeyboardInterrupt:
        print("\n已退出")
