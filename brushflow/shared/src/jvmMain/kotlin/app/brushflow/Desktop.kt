package app.brushflow

import java.io.File

/** Loads the engine built with `cargo build --release` in `engine/`. */
fun loadEngine() {
    val folder = System.getProperty("brushflow.engine") ?: "engine/target/release"
    System.load(File(folder, System.mapLibraryName("brushflow_engine")).absolutePath)
}
