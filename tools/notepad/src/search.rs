//! Find / replace engine working on byte ranges of the text.

use regex::{Regex, RegexBuilder};

#[derive(Clone, Copy, PartialEq, Eq, Hash, Debug)]
pub struct Opts {
    pub match_case: bool,
    pub whole_word: bool,
    pub regex: bool,
    /// "Extended" mode: `\n`, `\r`, `\t`, `\0`, `\xNN` and `\\` in the query and replacement.
    pub extended: bool,
    /// In regular-expression mode `.` also matches a newline.
    pub dotall: bool,
}

/// Expand the escapes of extended search mode.
pub fn unescape(s: &str) -> String {
    let mut out = String::new();
    let mut it = s.chars().peekable();
    while let Some(c) = it.next() {
        if c != '\\' {
            out.push(c);
            continue;
        }
        match it.next() {
            Some('n') => out.push('\n'),
            Some('r') => out.push('\r'),
            Some('t') => out.push('\t'),
            Some('0') => out.push('\0'),
            Some('\\') => out.push('\\'),
            Some('x') => {
                let h: String = (0..2).filter_map(|_| it.next_if(|c| c.is_ascii_hexdigit())).collect();
                match u32::from_str_radix(&h, 16).ok().and_then(char::from_u32) {
                    Some(ch) => out.push(ch),
                    None => out.push_str("\\x"),
                }
            }
            Some(o) => {
                out.push('\\');
                out.push(o);
            }
            None => out.push('\\'),
        }
    }
    out
}

pub fn build(query: &str, o: Opts) -> Result<Regex, String> {
    if query.is_empty() {
        return Err("empty".into());
    }
    let q = if o.extended && !o.regex { unescape(query) } else { query.to_owned() };
    let mut pat = if o.regex { q } else { regex::escape(&q) };
    if o.whole_word {
        pat = format!(r"\b(?:{pat})\b");
    }
    RegexBuilder::new(&pat).case_insensitive(!o.match_case).multi_line(true).dot_matches_new_line(o.dotall).build().map_err(|e| e.to_string())
}

pub fn find_all(text: &str, query: &str, o: Opts) -> Vec<(usize, usize)> {
    match build(query, o) {
        Ok(re) => re.find_iter(text).filter(|m| m.end() > m.start()).map(|m| (m.start(), m.end())).collect(),
        Err(_) => Vec::new(),
    }
}

/// Next match starting at or after byte `from`; wraps around when `wrap`.
pub fn next(matches: &[(usize, usize)], from: usize, wrap: bool) -> Option<(usize, usize)> {
    matches.iter().find(|m| m.0 >= from).or(if wrap { matches.first() } else { None }).copied()
}

/// Previous match ending at or before byte `before`.
pub fn prev(matches: &[(usize, usize)], before: usize, wrap: bool) -> Option<(usize, usize)> {
    matches.iter().rev().find(|m| m.1 <= before).or(if wrap { matches.last() } else { None }).copied()
}

pub fn replace_all(text: &str, query: &str, rep: &str, o: Opts) -> Option<(String, usize)> {
    let re = build(query, o).ok()?;
    let n = re.find_iter(text).filter(|m| m.end() > m.start()).count();
    if n == 0 {
        return Some((text.to_owned(), 0));
    }
    let rep = if o.extended && !o.regex { unescape(rep) } else { rep.to_owned() };
    let out = if o.regex { re.replace_all(text, rep.as_str()).into_owned() } else { re.replace_all(text, regex::NoExpand(&rep)).into_owned() };
    Some((out, n))
}

pub fn replace_one(matched: &str, query: &str, rep: &str, o: Opts) -> String {
    match build(query, o) {
        Ok(re) if o.regex => re.replace(matched, rep).into_owned(),
        _ if o.extended => unescape(rep),
        _ => rep.to_owned(),
    }
}
