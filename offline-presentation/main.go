// HAS-Station Briefing: offline launcher.
//
// Everything the deck needs is embedded in this executable. It serves the files
// on 127.0.0.1 only, opens them in a Microsoft Edge / Chrome app window (or the
// default browser), and exits once the window has been closed.
package main

import (
	"bytes"
	"embed"
	"io/fs"
	"net"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"sync/atomic"
	"time"
)

//go:embed site
var siteFS embed.FS

// The page pings /alive; when the pings stop the launcher quits.
const heartbeat = `<script>setInterval(()=>fetch('/alive',{cache:'no-store'}).catch(()=>{}),4000)</script></body>`

var lastPing atomic.Int64

func main() {
	root, _ := fs.Sub(siteFS, "site")
	files := http.FileServer(http.FS(root))
	index, _ := fs.ReadFile(root, "index.html")
	index = bytes.Replace(index, []byte("</body>"), []byte(heartbeat), 1)

	mux := http.NewServeMux()
	mux.HandleFunc("/alive", func(w http.ResponseWriter, r *http.Request) {
		lastPing.Store(time.Now().Unix())
		w.WriteHeader(http.StatusNoContent)
	})
	mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "no-store")
		if r.URL.Path == "/" || r.URL.Path == "/index.html" {
			lastPing.Store(time.Now().Unix())
			w.Header().Set("Content-Type", "text/html; charset=utf-8")
			w.Write(index)
			return
		}
		files.ServeHTTP(w, r)
	})

	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		os.Exit(1)
	}
	url := "http://" + ln.Addr().String() + "/"
	go http.Serve(ln, mux)

	lastPing.Store(time.Now().Unix())
	if cmd := appWindow(url); cmd != nil {
		cmd.Wait() // returns when the app window closes (own browser profile)
	} else {
		openDefault(url)
	}
	// Keep serving while any window still shows the deck; quit after it is gone.
	time.Sleep(3 * time.Second)
	for time.Now().Unix()-lastPing.Load() < 20 {
		time.Sleep(2 * time.Second)
	}
}

// appWindow starts Edge (always on Windows 10/11) or Chrome as a chromeless,
// maximized app window with its own temporary profile.
func appWindow(url string) *exec.Cmd {
	var candidates []string
	switch runtime.GOOS {
	case "windows":
		for _, base := range []string{os.Getenv("ProgramFiles(x86)"), os.Getenv("ProgramFiles"), os.Getenv("LocalAppData")} {
			if base == "" {
				continue
			}
			candidates = append(candidates,
				filepath.Join(base, `Microsoft\Edge\Application\msedge.exe`),
				filepath.Join(base, `Google\Chrome\Application\chrome.exe`))
		}
	case "darwin":
		candidates = []string{"/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"}
	}
	profile := filepath.Join(os.TempDir(), "has-station-briefing")
	for _, exe := range candidates {
		if _, err := os.Stat(exe); err != nil {
			continue
		}
		cmd := exec.Command(exe, "--app="+url, "--user-data-dir="+profile, "--start-maximized",
			"--no-first-run", "--no-default-browser-check", "--disable-features=Translate")
		if cmd.Start() == nil {
			return cmd
		}
	}
	return nil
}

func openDefault(url string) {
	switch runtime.GOOS {
	case "windows":
		exec.Command("rundll32", "url.dll,FileProtocolHandler", url).Start()
	case "darwin":
		exec.Command("open", url).Start()
	default:
		exec.Command("xdg-open", url).Start()
	}
}
