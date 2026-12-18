#!/bin/sh
# Build a self-contained Apple Silicon application using Go and macOS tools.
set -eu
cd "$(dirname "$0")"
bundle=output/An-Gioi.app/Contents
mkdir -p "$bundle/MacOS" "$bundle/Resources"
GOOS=darwin GOARCH=arm64 CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o "$bundle/MacOS/An-Gioi" portable.go launch_darwin.go
cat > "$bundle/Info.plist" <<'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleExecutable</key><string>An-Gioi</string>
  <key>CFBundleName</key><string>Ấn Giới</string>
  <key>CFBundleDisplayName</key><string>Ấn Giới</string>
  <key>CFBundleIdentifier</key><string>io.github.sonquangtrung910.angioi</string>
  <key>CFBundleVersion</key><string>5</string>
  <key>CFBundleShortVersionString</key><string>5.0</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>LSUIElement</key><true/>
  <key>CFBundleIconFile</key><string>AppIcon</string>
</dict>
</plist>
PLIST
if [ -f assets/AppIcon.icns ]; then cp assets/AppIcon.icns "$bundle/Resources/AppIcon.icns"; fi
plutil -lint "$bundle/Info.plist"
codesign --force --sign - output/An-Gioi.app
codesign --verify --strict output/An-Gioi.app
