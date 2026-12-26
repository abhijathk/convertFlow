//! Run engine commands from standard input, one per line: `<command id> <JSON parameters>`. `?` prints what
//! `inspect` returns.

use std::io::BufRead;

use brushflow_engine::Studio;
use serde_json::{Value, json};

fn main() {
    let mut studio = Studio::new();
    for line in std::io::stdin().lock().lines().map_while(Result::ok) {
        let line = line.trim();
        if line == "?" {
            println!("{}", studio.inspect());
        } else if !line.is_empty() {
            let (id, params) = line.split_once(' ').unwrap_or((line, "{}"));
            let params: Value = serde_json::from_str(params).unwrap_or(json!({}));
            match studio.command(id, params) {
                Ok(v) => println!("{id}: {v}"),
                Err(e) => println!("{id}: error: {e}"),
            }
        }
    }
}
