#!/bin/sh
# Construit l'application Mac du jeu et l'installe dans Applications.
#   npm run mac          → « Pouvoir Final » : la version en cours d'amélioration (port 47616, sauvegardes à part)
#   npm run mac:stable   → « Pouvoir » : l'appli de tous les jours (port 47615). À ne lancer que quand on veut la remplacer.
set -e
cd "$(dirname "$0")/.."
TARGET="${1:-final}"
if [ "$TARGET" = "stable" ]; then
  NAME="Pouvoir"; ID="fr.pouvoir.jeu"; PORT=47615; VERSION="4.2"; BUILD=42; BADGE=0
else
  NAME="Pouvoir Final"; ID="fr.pouvoir.jeu.final"; PORT=47616; VERSION="4.3"; BUILD=43; BADGE=1
fi
OUT=build-mac
APP="$OUT/$NAME.app"
echo "1/5 Construction du jeu…"
npm run build > /dev/null
echo "2/5 Préparation de l'application « $NAME »…"
rm -rf "$APP"
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources"
sed -e "s/@NAME@/$NAME/g" -e "s/@ID@/$ID/g" -e "s/@VERSION@/$VERSION/g" -e "s/@BUILD@/$BUILD/g" -e "s/@PORT@/$PORT/g" mac/Info.plist > "$APP/Contents/Info.plist"
cp -R dist "$APP/Contents/Resources/dist"
echo "3/5 Compilation (Swift)…"
swiftc -O -o "$APP/Contents/MacOS/Pouvoir" mac/main.swift -framework Cocoa -framework WebKit -framework Network
echo "4/5 Icône…"
ICON="$OUT/AppIcon.iconset"
SRC_ICON=public/icon-512.png
if [ "$BADGE" = "1" ]; then
  swift mac/badge.swift public/icon-512.png "$OUT/icon-final.png"
  SRC_ICON="$OUT/icon-final.png"
fi
rm -rf "$ICON"; mkdir -p "$ICON"
for s in 16 32 128 256 512; do
  sips -z $s $s "$SRC_ICON" --out "$ICON/icon_${s}x${s}.png" > /dev/null
  d=$((s * 2)); [ $d -le 1024 ] && sips -z $d $d "$SRC_ICON" --out "$ICON/icon_${s}x${s}@2x.png" > /dev/null
done
iconutil -c icns "$ICON" -o "$APP/Contents/Resources/AppIcon.icns"
codesign --force --deep -s - "$APP" > /dev/null 2>&1 || true
echo "5/5 Installation dans Applications…"
DEST=/Applications
[ -w "$DEST" ] || DEST="$HOME/Applications"
mkdir -p "$DEST"
# on ne remplace QUE l'appli de cette cible : « Pouvoir Final » ne touche jamais à « Pouvoir »
osascript -e "if application \"$NAME\" is running then tell application \"$NAME\" to quit" > /dev/null 2>&1 || true
rm -rf "$DEST/$NAME.app"
cp -R "$APP" "$DEST/$NAME.app"
/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister -f "$DEST/$NAME.app" > /dev/null 2>&1 || true
echo "$NAME est installé dans $DEST/$NAME.app"
