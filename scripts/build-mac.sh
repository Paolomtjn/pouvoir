#!/bin/sh
# Construit l'application Mac du jeu et l'installe dans Applications.
#   npm run mac          → « Pouvoir Labo » : la copie où on corrige et améliore (port 47617, sauvegardes à part)
#   npm run mac:stable   → « Pouvoir » : l'appli où le joueur a sa partie (port 47615). À ne lancer que quand il demande de la remplacer.
# L'identifiant et le port de « Pouvoir » ne doivent jamais changer : c'est ce qui garde sa partie sauvegardée.
set -e
cd "$(dirname "$0")/.."
TARGET="${1:-labo}"
if [ "$TARGET" = "stable" ]; then
  NAME="Pouvoir"; ID="fr.pouvoir.jeu"; PORT=47615; VERSION="4.4"; BUILD=44; BADGE=""
else
  NAME="Pouvoir Labo"; ID="fr.pouvoir.jeu.labo"; PORT=47617; VERSION="4.5"; BUILD=45; BADGE="LABO"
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
if [ -n "$BADGE" ]; then
  swift mac/badge.swift public/icon-512.png "$OUT/icon-badge.png" "$BADGE"
  SRC_ICON="$OUT/icon-badge.png"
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
# on ne remplace QUE l'appli de cette cible : « Pouvoir Labo » ne touche jamais à « Pouvoir »
# si le jeu est ouvert, on ne le ferme pas de force (on perdrait la partie depuis la dernière sauvegarde) :
# on attend que le joueur le quitte lui-même (⚙️ › Quitter le jeu), 30 minutes au plus
WAITED=0
while pgrep -f "$DEST/$NAME.app/Contents/MacOS" > /dev/null 2>&1; do
  if [ $WAITED -eq 0 ]; then echo "   « $NAME » est ouvert : j'attends que tu le quittes (⚙️ › Quitter le jeu)…"; fi
  if [ $WAITED -ge 1800 ]; then echo "« $NAME » est toujours ouvert : installation annulée, rien n'a été touché."; exit 1; fi
  sleep 5; WAITED=$((WAITED + 5))
done
rm -rf "$DEST/$NAME.app"
cp -R "$APP" "$DEST/$NAME.app"
/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister -f "$DEST/$NAME.app" > /dev/null 2>&1 || true
echo "$NAME est installé dans $DEST/$NAME.app"
