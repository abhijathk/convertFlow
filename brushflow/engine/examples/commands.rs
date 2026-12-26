//! Every engine command with its parameters, one JSON object per line: `cargo run --release --example commands`.
fn main() {
    if let Some(list) = brushflow_engine::Studio::new().commands().as_array() {
        for c in list {
            println!("{c}");
        }
    }
}
