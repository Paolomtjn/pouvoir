#!/bin/sh
# Met le jeu en ligne sur GitHub Pages (branche gh-pages). Usage : npm run deploy
set -e
cd "$(dirname "$0")/.."
npm run build
REMOTE=$(git remote get-url origin)
cd dist
touch .nojekyll
git init -q -b gh-pages
git add -A
git -c user.name="$(git -C .. config user.name)" -c user.email="$(git -C .. config user.email)" commit -q -m "Mise en ligne du jeu"
git -c credential.helper= -c credential.helper='!gh auth git-credential' push -q -f "$REMOTE" gh-pages
echo "Jeu mis en ligne."
