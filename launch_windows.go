package main

import (
	"os"
	"os/exec"
	"path/filepath"
	"syscall"
	"unsafe"
)

func launch(url string) error {
	for _, browser := range []string{`Microsoft\Edge\Application\msedge.exe`, `Google\Chrome\Application\chrome.exe`} {
		for _, key := range []string{"ProgramFiles(x86)", "ProgramFiles", "LOCALAPPDATA"} {
			root := os.Getenv(key)
			if !filepath.IsAbs(root) {
				continue
			}
			exe := filepath.Join(root, browser)
			if _, err := os.Stat(exe); err == nil {
				if exec.Command(exe, "--app="+url).Start() == nil {
					return nil
				}
			}
		}
	}
	// Open the default browser directly via the Windows Shell.
	open := syscall.NewLazyDLL("shell32.dll").NewProc("ShellExecuteW")
	result, _, _ := open.Call(0, 0, uintptr(unsafe.Pointer(syscall.StringToUTF16Ptr(url))), 0, 0, 1)
	if result <= 32 {
		return syscall.Errno(result)
	}
	return nil
}
func main() {
	if err := run(launch); err != nil {
		box := syscall.NewLazyDLL("user32.dll").NewProc("MessageBoxW")
		msg := syscall.StringToUTF16Ptr("Không mở được Ấn Giới. Hãy kiểm tra trình duyệt Edge hoặc Chrome.\n" + err.Error())
		title := syscall.StringToUTF16Ptr("Ấn Giới")
		box.Call(0, uintptr(unsafe.Pointer(msg)), uintptr(unsafe.Pointer(title)), 16)
	}
}
