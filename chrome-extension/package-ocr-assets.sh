#!/usr/bin/env bash
# Run on a Linux build machine with Node/npm, gzip, and Debian tesseract-ocr-eng.
set -euo pipefail
cd "$(dirname "$0")"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
npm install --prefix "$tmp" --ignore-scripts --no-audit --no-fund tesseract.js@7.0.0 tesseract.js-core@7.0.0
N="$tmp/node_modules"
mkdir -p ocr/vendor
cp "$N/tesseract.js/dist/tesseract.min.js" "$N/tesseract.js/dist/worker.min.js" ocr/vendor/
cp "$N/tesseract.js-core/tesseract-core-lstm.js" "$N/tesseract.js-core/tesseract-core-lstm.wasm" ocr/vendor/
cp "$N/tesseract.js/LICENSE.md" ocr/vendor/Tesseract-JS-LICENSE.md
cp "$N/tesseract.js-core/LICENSE" ocr/vendor/Tesseract-core-LICENSE.txt
gzip -c /usr/share/tesseract-ocr/5/tessdata/eng.traineddata > ocr/vendor/eng.traineddata.gz
cp /usr/share/doc/tesseract-ocr-eng/copyright ocr/vendor/eng-LICENSE.txt
