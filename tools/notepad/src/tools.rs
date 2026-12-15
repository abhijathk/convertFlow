//! Helpers: hashes, function list, bracket matching, word completion and small utilities.

use crate::syntax::Lang;
use regex::Regex;
use std::collections::BTreeSet;

/// Tiny xorshift random generator (no external crate needed).
pub struct Rng(u64);

impl Rng {
    pub fn new() -> Rng {
        let nanos = chrono::Local::now().timestamp_nanos_opt().unwrap_or(0) as u64;
        Rng(nanos | 1)
    }
    pub fn next(&mut self) -> u64 {
        let mut x = self.0;
        x ^= x << 13;
        x ^= x >> 7;
        x ^= x << 17;
        self.0 = x;
        x
    }
}

fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}

pub const HASHES: &[&str] = &["MD5", "SHA-1", "SHA-256", "SHA-512"];

pub fn hash(kind: usize, data: &[u8]) -> String {
    use md5::{Digest, Md5};
    match kind {
        0 => hex(&Md5::digest(data)),
        1 => hex(&sha1::Sha1::digest(data)),
        2 => hex(&sha2::Sha256::digest(data)),
        _ => hex(&sha2::Sha512::digest(data)),
    }
}

/// (0-based line, display name) for each function / class / section found.
pub fn functions(text: &str, lang: Lang) -> Vec<(usize, String)> {
    let pat = match lang {
        Lang::Rust => r"^\s*(?:pub(?:\([^)]*\))?\s+)?(?:async\s+)?(?:unsafe\s+)?(?:fn|struct|enum|trait|impl|mod)\s+(\w+(?:<[^>{]*>)?(?:\s+for\s+\w+)?)",
        Lang::Python => r"^\s*(?:async\s+)?(?:def|class)\s+(\w+)",
        Lang::JavaScript | Lang::TypeScript => r"^\s*(?:export\s+)?(?:default\s+)?(?:async\s+)?(?:function\*?\s+(\w+)|class\s+(\w+)|(?:const|let|var)\s+(\w+)\s*=\s*(?:async\s*)?(?:\([^)]*\)|\w+)\s*=>)",
        Lang::Go => r"^func\s+(?:\([^)]*\)\s*)?(\w+)|^type\s+(\w+)\s+(?:struct|interface)",
        Lang::Ruby | Lang::Lua | Lang::Perl | Lang::Php => r"^\s*(?:(?:public|private|protected|static)\s+)*(?:def|function|sub|class|module)\s+(\w+)",
        Lang::C | Lang::Cpp | Lang::CSharp | Lang::Java | Lang::Swift | Lang::Kotlin | Lang::Dart | Lang::Scala => {
            r"^\s*(?:(?:public|private|protected|internal|static|virtual|override|final|abstract|async|inline|const|unsigned|struct|class|fun|func|void|int|char|bool|float|double|long|short|string|auto|var|[A-Za-z_][\w:<>,\*&\[\]]*)\s+)+\**&?(\w+)\s*\([^;]*$|^\s*(?:class|struct|enum|interface|namespace)\s+(\w+)"
        }
        Lang::Shell => r"^\s*(?:function\s+)?(\w+)\s*\(\)",
        Lang::PowerShell => r"(?i)^\s*function\s+([\w-]+)",
        Lang::Markdown => r"^(#{1,6}\s+.+)$",
        Lang::Ini | Lang::Toml => r"^\s*(\[[^\]]+\])",
        Lang::Sql => r"(?i)^\s*create\s+(?:or\s+replace\s+)?(?:table|view|function|procedure|index)\s+(?:if\s+not\s+exists\s+)?([\w.]+)",
        Lang::Css => r"^([^\s@/}][^{]*?)\s*\{",
        Lang::Yaml => r"^([A-Za-z_][\w-]*):",
        Lang::Haskell => r"^([a-z]\w*)\s*::",
        Lang::Lisp => r"^\s*\((?:defun|defmacro|define|def)\s+(\S+)",
        Lang::Html | Lang::Xml => r"(?i)<(h[1-6]|title|section|header|footer|nav|form|script|style)\b[^>]*>",
        Lang::Latex => r"\\(?:chapter|section|subsection|subsubsection)\*?\{([^}]*)\}",
        Lang::Batch => r"^\s*:(\w+)",
        Lang::Makefile => r"^([A-Za-z_.][\w.-]*)\s*:",
        _ => return Vec::new(),
    };
    let Ok(re) = Regex::new(pat) else { return Vec::new() };
    let mut out = Vec::new();
    for (i, line) in text.split('\n').enumerate() {
        if line.len() > 400 {
            continue;
        }
        if let Some(c) = re.captures(line) {
            let name = (1..c.len()).find_map(|k| c.get(k)).map(|m| m.as_str().trim().to_owned()).unwrap_or_else(|| line.trim().to_owned());
            if matches!(lang, Lang::C | Lang::Cpp | Lang::CSharp | Lang::Java) && matches!(name.as_str(), "if" | "for" | "while" | "switch" | "return" | "else" | "catch") {
                continue;
            }
            out.push((i, name));
        }
    }
    out
}

/// Byte positions of the bracket at/next to `pos` and its partner.
pub fn matching_bracket(text: &str, pos: usize) -> Option<(usize, usize)> {
    let b = text.as_bytes();
    let pair = |c: u8| match c {
        b'(' => Some((b')', true)),
        b'[' => Some((b']', true)),
        b'{' => Some((b'}', true)),
        b')' => Some((b'(', false)),
        b']' => Some((b'[', false)),
        b'}' => Some((b'{', false)),
        _ => None,
    };
    let cands = [Some(pos), pos.checked_sub(1)];
    for p in cands.into_iter().flatten() {
        if p >= b.len() {
            continue;
        }
        let Some((other, forward)) = pair(b[p]) else { continue };
        let me = b[p];
        let mut depth = 0i32;
        if forward {
            for (i, &c) in b.iter().enumerate().skip(p) {
                if c == me {
                    depth += 1;
                } else if c == other {
                    depth -= 1;
                    if depth == 0 {
                        return Some((p, i));
                    }
                }
            }
        } else {
            for i in (0..=p).rev() {
                let c = b[i];
                if c == me {
                    depth += 1;
                } else if c == other {
                    depth -= 1;
                    if depth == 0 {
                        return Some((i, p));
                    }
                }
            }
        }
    }
    None
}

/// Innermost brackets that enclose byte range `a..b`: (open, close) byte positions.
pub fn enclosing_brackets(text: &str, a: usize, b: usize) -> Option<(usize, usize)> {
    let bytes = text.as_bytes();
    let mut stack: Vec<usize> = Vec::new();
    let mut best: Option<(usize, usize)> = None;
    for (i, &c) in bytes.iter().enumerate() {
        match c {
            b'(' | b'[' | b'{' => stack.push(i),
            b')' | b']' | b'}' => {
                if let Some(o) = stack.pop() {
                    if o < a.max(1) && i >= b && (o + 1 <= a) && best.map_or(true, |(bo, _)| o > bo) {
                        best = Some((o, i));
                    }
                }
            }
            _ => {}
        }
    }
    best
}

pub fn words(text: &str) -> BTreeSet<String> {
    let mut set = BTreeSet::new();
    let mut cur = String::new();
    for c in text.chars().chain(std::iter::once(' ')) {
        if c.is_alphanumeric() || c == '_' {
            cur.push(c);
        } else {
            if cur.chars().count() >= 3 && !cur.chars().next().map_or(false, |c| c.is_ascii_digit()) {
                set.insert(std::mem::take(&mut cur));
            }
            cur.clear();
        }
    }
    set
}

pub fn url_encode(s: &str) -> String {
    let mut out = String::new();
    for b in s.bytes() {
        if b.is_ascii_alphanumeric() || matches!(b, b'-' | b'_' | b'.' | b'~') {
            out.push(b as char);
        } else if b == b' ' {
            out.push('+');
        } else {
            out.push_str(&format!("%{b:02X}"));
        }
    }
    out
}

/// Format number `n` for the column editor: radix 10/16/8/2, optional zero padding.
pub fn format_radix(n: i64, radix: u32, pad: usize) -> String {
    let s = match radix {
        16 => format!("{n:x}"),
        8 => format!("{n:o}"),
        2 => format!("{n:b}"),
        _ => n.to_string(),
    };
    format!("{s:0>pad$}")
}
