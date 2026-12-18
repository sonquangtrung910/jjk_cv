#!/usr/bin/env python3
"""Serve only the public files of Ấn Giới over loopback. No camera data endpoints."""
from functools import partial
from http.client import HTTPConnection, HTTPException
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlsplit
import argparse
import subprocess
import sys
import webbrowser

ROOT = Path(__file__).resolve().parent


class LocalApp(SimpleHTTPRequestHandler):
    extensions_map = {
        **SimpleHTTPRequestHandler.extensions_map,
        '.mjs': 'text/javascript', '.js': 'text/javascript',
        '.wasm': 'application/wasm', '.task': 'application/octet-stream',
        '.woff2': 'font/woff2', '.tflite': 'application/octet-stream',
    }

    def send_head(self):
        if self.headers.get('Host') not in {f'{name}:{self.server.server_port}' for name in ('127.0.0.1', 'localhost')}:
            self.send_error(403)
            return
        path = unquote(urlsplit(self.path).path).lstrip('/') or 'index.html'
        target = (ROOT / path).resolve()
        if not target.is_relative_to(ROOT) or not target.is_file():
            self.send_error(404)
            return
        rel = target.relative_to(ROOT)
        public = rel.parts[0] in ('vendor', 'assets') or (
            len(rel.parts) == 1 and (rel.suffix in ('.mjs', '.css') or path == 'index.html'))
        if not public:
            self.send_error(404)
            return
        self.path = '/' + str(rel)
        return super().send_head()

    def end_headers(self):
        self.send_header('Permissions-Policy', 'camera=(self), microphone=(), geolocation=()')
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header('Content-Security-Policy', "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; "
                         "style-src 'self' 'unsafe-inline'; worker-src 'self'; frame-ancestors 'none'; object-src 'none'")
        self.send_header('Cache-Control', 'no-cache')
        super().end_headers()

    def log_message(self, fmt, *args):
        pass


def open_page(url):
    if sys.platform != "darwin":
        webbrowser.open(url)
        return
    try:
        subprocess.run(['open', '-a', 'Google Chrome', url], check=True)
    except (FileNotFoundError, subprocess.CalledProcessError):
        webbrowser.open(url)


def same_app(port):
    # Keep the same localStorage origin when the launcher is double-clicked again.
    client = HTTPConnection('127.0.0.1', port, timeout=1)
    try:
        index = (ROOT / 'index.html').read_bytes()
        client.request('GET', '/index.html')
        response = client.getresponse()
        return response.status == 200 and response.read(len(index)+1) == index
    except (OSError, HTTPException):
        return False
    finally:
        client.close()


def main():
    parser = argparse.ArgumentParser(description='Ấn Giới · Camera và hiệu ứng chạy ngay trên máy.')
    parser.add_argument('--open', action='store_true', help='Mở trình duyệt khi khởi động')
    parser.add_argument('--port', type=int, default=8765)
    args = parser.parse_args()
    handler = partial(LocalApp, directory=str(ROOT))
    try:
        httpd = ThreadingHTTPServer(('127.0.0.1', args.port), handler)
    except OSError as exc:
        import errno
        if exc.errno != errno.EADDRINUSE:
            raise
        if args.open and same_app(args.port):
            open_page(f'http://127.0.0.1:{args.port}/')
            return
        httpd = ThreadingHTTPServer(('127.0.0.1', 0), handler)
    url = f'http://127.0.0.1:{httpd.server_port}/'
    print(f'ẤN GIỚI   {url}\nGiữ cửa sổ này khi dùng ứng dụng. Nhấn Control + C để tắt máy chủ.', flush=True)
    if args.open:
        open_page(url)
    with httpd:
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print('\nĐã đóng Ấn Giới.')


if __name__ == '__main__':
    main()
