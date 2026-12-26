# brushFlow

A painting and photo editing app for Android tablets, built on the PhotoCraft engine.

| Folder | What it is |
|---|---|
| `engine/` | The PhotoCraft engine (public version 0.24.6, unchanged, pinned to one commit) behind one plain object, `Studio`. |

## Engine

`Studio` takes and returns plain data: JSON text, points and RGBA bytes. Android reaches it through `src/jni_api.rs`. That file is left out of a WebAssembly build, which uses `Studio` directly.

    cd engine
    cargo test --release                                  # drawing, undo, saving and opening
    cargo run --release --example commands                # every engine command and its parameters
    cargo check --lib --target wasm32-unknown-unknown     # the web build still compiles

On WebAssembly, use `open_bytes`, `save_bytes` and `export_bytes`: the versions that take a file path are not there.
