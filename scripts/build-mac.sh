#!/bin/sh
# Construit l'application Pouvoir.app pour Mac et l'installe dans Applications.
#   npm run mac
set -e
cd "$(dirname "$0")/.."
OUT=build-mac
APP="$OUT/Pouvoir.app"
echo "1/5 Construction du jeu…"
npm run build > /dev/null
echo "2/5 Préparation de l'application…"
rm -rf "$APP"
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources"
cp mac/Info.plist "$APP/Contents/Info.plist"
cp -R dist "$APP/Contents/Resources/dist"
echo "3/5 Compilation (Swift)…"
swiftc -O -o "$APP/Contents/MacOS/Pouvoir" mac/main.swift -framework Cocoa -framework WebKit -framework Network
echo "4/5 Icône…"
ICON="$OUT/AppIcon.iconset"
rm -rf "$ICON"; mkdir -p "$ICON"
for s in 16 32 128 256 512; do
  sips -z $s $s public/icon-512.png --out "$ICON/icon_${s}x${s}.png" > /dev/null
  d=$((s * 2)); [ $d -le 1024 ] && sips -z $d $d public/icon-512.png --out "$ICON/icon_${s}x${s}@2x.png" > /dev/null
done
iconutil -c icns "$ICON" -o "$APP/Contents/Resources/AppIcon.icns"
codesign --force --deep -s - "$APP" > /dev/null 2>&1 || true
echo "5/5 Installation dans Applications…"
DEST=/Applications
[ -w "$DEST" ] || DEST="$HOME/Applications"
mkdir -p "$DEST"
rm -rf "$DEST/Pouvoir.app"
cp -R "$APP" "$DEST/Pouvoir.app"
echo "Pouvoir est installé dans $DEST/Pouvoir.app"
