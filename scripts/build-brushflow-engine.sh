#!/usr/bin/env bash
# Builds the brushFlow engine for the website's new Image Editor into public/brushflow-editor/engine.
# Needs Rust with the wasm32-unknown-unknown target and wasm-bindgen-cli 0.2.130.
set -euo pipefail
here="$(cd "$(dirname "$0")/.." && pwd)"
out="$here/public/brushflow-editor/engine"
wasm="${1:-}"
if [ -z "$wasm" ]; then
  (cd "$here/brushflow-web" && cargo build --release --target wasm32-unknown-unknown)
  wasm="$here/brushflow-web/target/wasm32-unknown-unknown/release/brushflow_web.wasm"
fi
tmp="$(mktemp -d)"
wasm-bindgen --target web --no-typescript --remove-name-section --remove-producers-section --out-name brushflow_web --out-dir "$tmp" "$wasm"
mkdir -p "$out"
find "$out" -maxdepth 1 -type f \( -name 'brushflow_web*' -o -name 'engine-*' -o -name manifest.json \) -delete
cp "$tmp/brushflow_web.js" "$out/"
hash="$(sha256sum "$tmp/brushflow_web_bg.wasm" | cut -c1-12)"
split -b 20000000 -d -a 1 "$tmp/brushflow_web_bg.wasm" "$out/engine-$hash-"
node -e '
const fs = require("fs"); const dir = process.argv[1];
const parts = fs.readdirSync(dir).filter((f) => f.startsWith("engine-")).sort().map((f) => ({ file: f, size: fs.statSync(dir + "/" + f).size }));
fs.writeFileSync(dir + "/manifest.json", JSON.stringify({ parts }, null, 1) + "\n");
console.log(parts);' "$out"
rm -rf "$tmp"
