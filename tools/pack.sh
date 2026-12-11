#!/bin/sh
# Puts the page together in dist/: web/, the core as WebAssembly, and the
# version and file list of the service worker. Any web server can serve it.
set -eu
cd "$(dirname "$0")/.."
rm -rf dist
mkdir dist
cp -R web/. dist/
(cd core && almide build src/main.almd --target wasm --host js -o ../dist/core.wasm)
rm dist/core.d.ts
cd dist
version=$(find . -type f | LC_ALL=C sort | xargs shasum | shasum | cut -c1-12)
# The fonts that are not the standard ones are fetched when they are chosen.
files=$(find . -type f ! -name sw.js ! -name 'LICENSE-*' ! -name 'PlemolJP*' ! -name 'Moralerspace*' ! -name 'HackGen*' | LC_ALL=C sort | sed 's|^\./||; s|^index.html$||; s|.*|"./&"|' | paste -sd, -)
sed "s|VERSION|$version|; s|\"FILES\"|$files|" sw.js > sw.js.new
mv sw.js.new sw.js
touch .nojekyll
echo "dist/ $version"
