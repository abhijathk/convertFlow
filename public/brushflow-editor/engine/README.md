# brushFlow engine for the website

The engine is public PhotoCraft 0.24.6, unchanged, used through the brushFlow `Studio` object
(branch `claude/project-thread-iejwg5`, folder `brushflow/engine`). PhotoCraft's licence and
notices are in this folder.

The `engine-*` files are one WebAssembly file split into parts of 20 MB, because the host takes
files of 25 MB at most. `manifest.json` lists them, and `../engine-loader.js` joins them.

Rebuild with `scripts/build-brushflow-engine.sh` (Rust with the `wasm32-unknown-unknown` target and
`wasm-bindgen-cli` 0.2.130). The browser connector is in `brushflow-web/`.
