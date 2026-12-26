# brushflow-web

Connects the brushFlow engine (`Studio`, from `brushflow/engine` on branch `claude/project-thread-iejwg5`)
to the browser for the website's new Image Editor in `public/brushflow-editor/`.

It takes and returns plain data: JSON text, flat number arrays and RGBA bytes. The engine is used
unchanged. Thumbnails, the selection outline and the colour picker are done here, because the engine
does not export those helpers yet.

    ../scripts/build-brushflow-engine.sh      # build, run wasm-bindgen, split and write the manifest

Stroke points are 6 numbers each: x, y, pressure (below 0 when the input has none), tilt x, tilt y, time in ms.
