//! Runs engine commands from standard input, one `id {params}` a line, and prints the answers.

use std::io::BufRead;
fn main() {
    let mut s = brushflow_engine::Studio::new();
    for l in std::io::stdin().lock().lines() {
        let l = l.unwrap();
        if l.trim().is_empty() {
            continue;
        }
        let (id, p) = l.split_once(' ').unwrap_or((&l, "{}"));
        let r = if id == "inspect" {
            Ok(s.inspect())
        } else {
            s.command(id, serde_json::from_str(p).expect("json"))
        };
        match r {
            Ok(v) => println!("{id}: {v}"),
            Err(e) => println!("{id} ERR {e}"),
        }
    }
}
