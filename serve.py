"""Loopback-only live relay. Each active tab owns one upstream connection."""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import json
import websocket

class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        if self.headers.get('Host') != '127.0.0.1:8765':
            return self.send_error(403)
        if self.path == '/':
            page = Path(__file__).with_name('index.html').read_bytes()
            self.send_response(200)
            self.send_header('Content-Type','text/html; charset=utf-8')
            self.send_header('Content-Length',str(len(page)))
            self.end_headers()
            self.wfile.write(page)
            return
        if self.path not in ['/feed/'+pair for pair in ('BTCUSDT','ETHUSDT','SOLUSDT')]:
            return self.send_error(404)
        symbol=self.path.split('/')[-1].lower()
        try:
            ws=websocket.create_connection('wss://data-stream.binance.vision/ws/'+symbol+'@depth@100ms',timeout=10)
        except Exception:
            return self.send_error(502)
        try:
            self.send_response(200)
            self.send_header('Content-Type','text/event-stream')
            self.send_header('Cache-Control','no-store')
            self.end_headers()
            for _ in range(10000):
                data=json.loads(ws.recv())
                meta={k:data[k] for k in ['e','s','U','u','E']}
                self.wfile.write(('data: '+json.dumps(meta)+'\n\n').encode())
                self.wfile.flush()
        except (OSError,ValueError,KeyError,websocket.WebSocketException):
            pass
        finally:
            ws.close()

if __name__=='__main__':
    print('Open http://127.0.0.1:8765',flush=True)
    ThreadingHTTPServer(('127.0.0.1',8765),Handler).serve_forever()
