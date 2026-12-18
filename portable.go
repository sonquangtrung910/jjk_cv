// Build with the Go standard library only. See README.md.
package main

import (
	"embed"
	"fmt"
	"net"
	"net/http"
	"path"
	"strings"
	"sync"
	"time"
)

//go:embed index.html style.css *.mjs assets/fonts assets/seal.svg vendor
var files embed.FS

var mime = map[string]string{
	".mjs": "text/javascript", ".js": "text/javascript", ".css": "text/css",
	".html": "text/html; charset=utf-8", ".svg": "image/svg+xml", ".woff2": "font/woff2",
	".wasm": "application/wasm", ".task": "application/octet-stream", ".tflite": "application/octet-stream",
}

const sessionScript = "const session=new EventSource('/window'); window.addEventListener('pagehide',()=>session.close()); window.addEventListener('pageshow',e=>{if(e.persisted) location.reload()})"

func run(open func(string) error) error {
	var listener net.Listener
	var err error
	for p := 8765; p <= 8785; p++ {
		addr := fmt.Sprintf("127.0.0.1:%d", p)
		listener, err = net.Listen("tcp4", addr)
		if err == nil {
			break
		}
		c := http.Client{Timeout: 600 * time.Millisecond, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
		if r, e := c.Head("http://" + addr + "/"); e == nil {
			r.Body.Close()
			if r.Header.Get("X-An-Gioi") == "portable-v5" {
				return open("http://" + addr + "/")
			}
		}
	}
	if err != nil {
		return err
	}
	defer listener.Close()
	host := listener.Addr().String()
	var mu sync.Mutex
	windows := 0
	deadline := time.Now().Add(2 * time.Minute)
	server := &http.Server{ReadHeaderTimeout: 5 * time.Second, IdleTimeout: 30 * time.Second}
	server.Handler = http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Host != host || (r.Method != "GET" && r.Method != "HEAD") || r.Header.Get("Sec-Fetch-Site") == "cross-site" {
			http.Error(w, "Forbidden", 403)
			return
		}
		h := w.Header()
		h.Set("X-An-Gioi", "portable-v5")
		h.Set("Cache-Control", "no-store")
		h.Set("X-Content-Type-Options", "nosniff")
		h.Set("Permissions-Policy", "camera=(self), microphone=(), geolocation=()")
		h.Set("Content-Security-Policy", "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; worker-src 'self'; frame-ancestors 'none'; object-src 'none'")
		name := strings.TrimPrefix(r.URL.Path, "/")
		if name == "window" && r.Method == "GET" {
			mu.Lock()
			windows++
			mu.Unlock()
			defer func() { mu.Lock(); windows--; deadline = time.Now().Add(10 * time.Second); mu.Unlock() }()
			h.Set("Content-Type", "text/event-stream")
			ticker := time.NewTicker(5 * time.Second)
			defer ticker.Stop()
			for {
				if _, e := fmt.Fprint(w, ": connected\n\n"); e != nil {
					return
				}
				w.(http.Flusher).Flush()
				select {
				case <-r.Context().Done():
					return
				case <-ticker.C:
				}
			}
		}
		if name == "session.js" {
			h.Set("Content-Type", "text/javascript")
			fmt.Fprint(w, sessionScript)
			return
		}
		if name == "" {
			name = "index.html"
		}
		content, e := files.ReadFile(name)
		if e != nil {
			http.NotFound(w, r)
			return
		}
		if name == "index.html" {
			content = []byte(strings.Replace(string(content), "</head>", `<script type="module" src="session.js"></script></head>`, 1))
		}
		typ := mime[path.Ext(name)]
		if typ == "" {
			typ = "text/plain"
		}
		h.Set("Content-Type", typ)
		w.Write(content)
	})
	done := make(chan error, 1)
	go func() { done <- server.Serve(listener) }()
	defer server.Close()
	if err := open("http://" + host + "/"); err != nil {
		return err
	}
	ticker := time.NewTicker(time.Second)
	defer ticker.Stop()
	for {
		select {
		case err := <-done:
			return err
		case now := <-ticker.C:
			mu.Lock()
			idle := windows == 0 && now.After(deadline)
			mu.Unlock()
			if idle {
				return nil
			}
		}
	}
}
