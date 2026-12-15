//! Editing commands that rewrite a document's text (line, case, blank and comment operations).

use crate::doc::{byte_of_char, char_of_byte, Doc};

/// Byte bounds of the whole lines touched by the selection (without the final newline).
fn block_bounds(text: &str, sa: usize, sb: usize) -> (usize, usize) {
    let start = text[..sa].rfind('\n').map(|i| i + 1).unwrap_or(0);
    let mut eb = sb;
    if sb > sa && text.as_bytes()[sb - 1] == b'\n' {
        eb = sb - 1;
    }
    let end = text[eb..].find('\n').map(|i| eb + i).unwrap_or(text.len());
    (start, end)
}

fn sel_bytes(doc: &Doc) -> (usize, usize) {
    let (a, b) = doc.sel();
    (byte_of_char(&doc.text, a), byte_of_char(&doc.text, b))
}

/// Replace bytes `bs..be` with `new` and select `sel` (character indices in the new text).
fn splice(doc: &mut Doc, bs: usize, be: usize, new: &str, sel: (usize, usize)) {
    let mut t = String::with_capacity(doc.text.len() + new.len());
    t.push_str(&doc.text[..bs]);
    t.push_str(new);
    t.push_str(&doc.text[be..]);
    doc.set_text(t, Some(sel));
}

/// Apply `f` to the selected lines (or the whole document when nothing is selected and `whole`).
fn map_lines(doc: &mut Doc, whole: bool, f: impl FnOnce(Vec<String>) -> Vec<String>) {
    if doc.read_only {
        return;
    }
    let (bs, be) = if whole && !doc.has_selection() {
        (0, doc.text.len())
    } else {
        let (sa, sb) = sel_bytes(doc);
        block_bounds(&doc.text, sa, sb)
    };
    let lines: Vec<String> = doc.text[bs..be].split('\n').map(str::to_owned).collect();
    let out = f(lines).join("\n");
    let start = char_of_byte(&doc.text, bs);
    let sel = (start, start + out.chars().count());
    splice(doc, bs, be, &out, sel);
}

pub fn duplicate_line(doc: &mut Doc) {
    if doc.read_only {
        return;
    }
    let (sa, sb) = sel_bytes(doc);
    let (bs, be) = block_bounds(&doc.text, sa, sb);
    let block = doc.text[bs..be].to_owned();
    let ins = format!("\n{block}");
    let (a, b) = doc.sel();
    let shift = block.chars().count() + 1;
    let mut t = doc.text.clone();
    t.insert_str(be, &ins);
    doc.set_text(t, Some((a + shift, b + shift)));
}

pub fn delete_line(doc: &mut Doc) {
    if doc.read_only {
        return;
    }
    let (sa, sb) = sel_bytes(doc);
    let (bs, mut be) = block_bounds(&doc.text, sa, sb);
    let mut bs2 = bs;
    if be < doc.text.len() {
        be += 1;
    } else if bs2 > 0 {
        bs2 -= 1;
    }
    let c = char_of_byte(&doc.text, bs2);
    splice(doc, bs2, be, "", (c, c));
}

pub fn move_line(doc: &mut Doc, up: bool) {
    if doc.read_only {
        return;
    }
    let (sa, sb) = sel_bytes(doc);
    let (bs, be) = block_bounds(&doc.text, sa, sb);
    let (a, b) = doc.sel();
    if up {
        if bs == 0 {
            return;
        }
        let prev_start = doc.text[..bs - 1].rfind('\n').map(|i| i + 1).unwrap_or(0);
        let prev = doc.text[prev_start..bs - 1].to_owned();
        let block = doc.text[bs..be].to_owned();
        let shift = prev.chars().count() + 1;
        splice(doc, prev_start, be, &format!("{block}\n{prev}"), (a - shift, b - shift));
    } else {
        if be >= doc.text.len() {
            return;
        }
        let next_end = doc.text[be + 1..].find('\n').map(|i| be + 1 + i).unwrap_or(doc.text.len());
        let next = doc.text[be + 1..next_end].to_owned();
        let block = doc.text[bs..be].to_owned();
        let shift = next.chars().count() + 1;
        splice(doc, bs, next_end, &format!("{next}\n{block}"), (a + shift, b + shift));
    }
}

pub fn join_lines(doc: &mut Doc) {
    if doc.read_only {
        return;
    }
    let (sa, mut sb) = sel_bytes(doc);
    if sa == sb {
        // Join the current line with the next one.
        sb = doc.text[sa..].find('\n').map(|i| sa + i + 1).unwrap_or(sa);
    }
    let (bs, mut be) = block_bounds(&doc.text, sa, sb);
    if sa == sb || !doc.text[bs..be].contains('\n') {
        if be < doc.text.len() {
            be = doc.text[be + 1..].find('\n').map(|i| be + 1 + i).unwrap_or(doc.text.len());
        }
    }
    let joined = doc.text[bs..be].split('\n').map(str::trim).filter(|s| !s.is_empty()).collect::<Vec<_>>().join(" ");
    let start = char_of_byte(&doc.text, bs);
    let sel = (start, start + joined.chars().count());
    splice(doc, bs, be, &joined, sel);
}

pub fn split_lines(doc: &mut Doc, width: usize) {
    map_lines(doc, true, |lines| {
        let mut out = Vec::new();
        for l in lines {
            let mut cur = String::new();
            for w in l.split_whitespace() {
                if !cur.is_empty() && cur.chars().count() + 1 + w.chars().count() > width {
                    out.push(std::mem::take(&mut cur));
                }
                if !cur.is_empty() {
                    cur.push(' ');
                }
                cur.push_str(w);
            }
            out.push(cur);
        }
        out
    });
}

pub fn insert_blank_line(doc: &mut Doc, above: bool) {
    if doc.read_only {
        return;
    }
    let (sa, sb) = sel_bytes(doc);
    let (bs, be) = block_bounds(&doc.text, sa, sb);
    let (pos, ins) = if above { (bs, "\n") } else { (be, "\n") };
    let mut t = doc.text.clone();
    t.insert_str(pos, ins);
    let c = char_of_byte(&t, if above { bs } else { be + 1 });
    doc.set_text(t, Some((c, c)));
}

#[derive(Clone, Copy)]
pub enum CaseMode {
    Upper,
    Lower,
    Proper,
    ProperBlend,
    Sentence,
    SentenceBlend,
    Invert,
    Random,
}

pub fn convert_case(doc: &mut Doc, mode: CaseMode) {
    if doc.read_only || !doc.has_selection() {
        return;
    }
    let (a, b) = doc.sel();
    let sel = doc.selected_text();
    let out: String = match mode {
        CaseMode::Upper => sel.to_uppercase(),
        CaseMode::Lower => sel.to_lowercase(),
        CaseMode::Proper | CaseMode::ProperBlend => {
            let blend = matches!(mode, CaseMode::ProperBlend);
            let mut prev_alpha = false;
            sel.chars()
                .map(|c| {
                    let r = if prev_alpha { if blend { c.to_string() } else { c.to_lowercase().collect::<String>() } } else { c.to_uppercase().collect::<String>() };
                    prev_alpha = c.is_alphanumeric() || c == '\'';
                    r
                })
                .collect()
        }
        CaseMode::Sentence | CaseMode::SentenceBlend => {
            let blend = matches!(mode, CaseMode::SentenceBlend);
            let mut start = true;
            sel.chars()
                .map(|c| {
                    let r = if c.is_alphabetic() && start { c.to_uppercase().collect::<String>() } else if blend { c.to_string() } else { c.to_lowercase().collect::<String>() };
                    if c.is_alphabetic() {
                        start = false;
                    } else if matches!(c, '.' | '!' | '?' | '\n') {
                        start = true;
                    }
                    r
                })
                .collect()
        }
        CaseMode::Random => {
            let mut r = crate::tools::Rng::new();
            sel.chars().map(|c| if r.next() % 2 == 0 { c.to_uppercase().collect::<String>() } else { c.to_lowercase().collect::<String>() }).collect()
        }
        CaseMode::Invert => sel
            .chars()
            .map(|c| if c.is_uppercase() { c.to_lowercase().collect::<String>() } else { c.to_uppercase().collect::<String>() })
            .collect(),
    };
    let bs = byte_of_char(&doc.text, a);
    let be = byte_of_char(&doc.text, b);
    let n = out.chars().count();
    splice(doc, bs, be, &out, (a, a + n));
}

#[derive(Clone, Copy, PartialEq)]
pub enum SortMode {
    Asc,
    Desc,
    AscNoCase,
    DescNoCase,
    ByLength,
    ByLengthDesc,
    Reverse,
    Numeric,
    NumericDesc,
    DecimalDot,
    DecimalDotDesc,
    DecimalComma,
    DecimalCommaDesc,
    Locale,
    LocaleDesc,
    Random,
}

fn leading_number(l: &str, comma: bool) -> f64 {
    let t = l.trim();
    let t: String = if comma { t.replace('.', "").replace(',', ".") } else { t.replace(',', "") };
    let end = t.char_indices().find(|(i, c)| !(c.is_ascii_digit() || *c == '.' || (*c == '-' && *i == 0))).map(|(i, _)| i).unwrap_or(t.len());
    t[..end].parse().unwrap_or(f64::MAX)
}

pub fn sort_lines(doc: &mut Doc, mode: SortMode) {
    map_lines(doc, true, |mut lines| {
        match mode {
            SortMode::Asc => lines.sort(),
            SortMode::Desc => lines.sort_by(|a, b| b.cmp(a)),
            SortMode::AscNoCase => lines.sort_by_key(|l| l.to_lowercase()),
            SortMode::DescNoCase => lines.sort_by_key(|l| std::cmp::Reverse(l.to_lowercase())),
            SortMode::ByLength => lines.sort_by_key(|l| l.chars().count()),
            SortMode::ByLengthDesc => lines.sort_by_key(|l| std::cmp::Reverse(l.chars().count())),
            SortMode::Reverse => lines.reverse(),
            SortMode::NumericDesc => lines.sort_by(|a, b| leading_number(b, false).partial_cmp(&leading_number(a, false)).unwrap_or(std::cmp::Ordering::Equal)),
            SortMode::DecimalDot => lines.sort_by(|a, b| leading_number(a, false).partial_cmp(&leading_number(b, false)).unwrap_or(std::cmp::Ordering::Equal)),
            SortMode::DecimalDotDesc => lines.sort_by(|a, b| leading_number(b, false).partial_cmp(&leading_number(a, false)).unwrap_or(std::cmp::Ordering::Equal)),
            SortMode::DecimalComma => lines.sort_by(|a, b| leading_number(a, true).partial_cmp(&leading_number(b, true)).unwrap_or(std::cmp::Ordering::Equal)),
            SortMode::DecimalCommaDesc => lines.sort_by(|a, b| leading_number(b, true).partial_cmp(&leading_number(a, true)).unwrap_or(std::cmp::Ordering::Equal)),
            SortMode::Locale => lines.sort_by(|a, b| a.to_lowercase().cmp(&b.to_lowercase()).then(a.cmp(b))),
            SortMode::LocaleDesc => lines.sort_by(|a, b| b.to_lowercase().cmp(&a.to_lowercase()).then(b.cmp(a))),
            SortMode::Random => {
                let mut r = crate::tools::Rng::new();
                for i in (1..lines.len()).rev() {
                    lines.swap(i, (r.next() as usize) % (i + 1));
                }
            }
            SortMode::Numeric => lines.sort_by(|a, b| {
                let na: f64 = a.trim().split(|c: char| !(c.is_ascii_digit() || c == '.' || c == '-')).next().and_then(|s| s.parse().ok()).unwrap_or(f64::MAX);
                let nb: f64 = b.trim().split(|c: char| !(c.is_ascii_digit() || c == '.' || c == '-')).next().and_then(|s| s.parse().ok()).unwrap_or(f64::MAX);
                na.partial_cmp(&nb).unwrap_or(std::cmp::Ordering::Equal)
            }),
        }
        lines
    });
}

pub fn remove_duplicate_lines(doc: &mut Doc, consecutive_only: bool) {
    map_lines(doc, true, |lines| {
        let mut seen = std::collections::HashSet::new();
        let mut out: Vec<String> = Vec::new();
        for l in lines {
            if consecutive_only {
                if out.last() != Some(&l) {
                    out.push(l);
                }
            } else if seen.insert(l.clone()) {
                out.push(l);
            }
        }
        out
    });
}

pub fn remove_empty_lines(doc: &mut Doc, blank_too: bool) {
    map_lines(doc, true, |lines| lines.into_iter().filter(|l| if blank_too { !l.trim().is_empty() } else { !l.is_empty() }).collect());
}

#[derive(Clone, Copy)]
pub enum TrimMode {
    Trailing,
    Leading,
    Both,
}

pub fn trim_lines(doc: &mut Doc, mode: TrimMode) {
    map_lines(doc, true, |lines| {
        lines
            .into_iter()
            .map(|l| match mode {
                TrimMode::Trailing => l.trim_end().to_owned(),
                TrimMode::Leading => l.trim_start().to_owned(),
                TrimMode::Both => l.trim().to_owned(),
            })
            .collect()
    });
}

pub fn indent(doc: &mut Doc, unit: &str) {
    let unit = unit.to_owned();
    map_lines(doc, false, move |lines| lines.into_iter().map(|l| if l.is_empty() { l } else { format!("{unit}{l}") }).collect());
}

pub fn unindent(doc: &mut Doc, tab_size: usize) {
    map_lines(doc, false, move |lines| {
        lines
            .into_iter()
            .map(|l| {
                if let Some(r) = l.strip_prefix('\t') {
                    r.to_owned()
                } else {
                    let n = l.chars().take(tab_size).take_while(|c| *c == ' ').count();
                    l[n..].to_owned()
                }
            })
            .collect()
    });
}

/// Tab key: indent a multi-line selection, otherwise insert a tab or spaces at the cursor.
pub fn tab_key(doc: &mut Doc, use_spaces: bool, tab_size: usize, shift: bool) {
    let unit = if use_spaces { " ".repeat(tab_size) } else { "\t".to_owned() };
    let multi = doc.has_selection() && doc.selected_text().contains('\n');
    if shift {
        if doc.has_selection() || true {
            unindent(doc, tab_size);
        }
    } else if multi {
        indent(doc, &unit);
    } else if use_spaces && !doc.has_selection() {
        let (line, col) = doc.line_col(doc.cursor.0);
        let _ = line;
        let n = tab_size - ((col - 1) % tab_size);
        insert_text(doc, &" ".repeat(n));
    } else {
        insert_text(doc, &unit);
    }
}

pub fn insert_text(doc: &mut Doc, s: &str) {
    if doc.read_only {
        return;
    }
    let (a, b) = doc.sel();
    let bs = byte_of_char(&doc.text, a);
    let be = byte_of_char(&doc.text, b);
    let c = a + s.chars().count();
    splice(doc, bs, be, s, (c, c));
}

/// Enter key with automatic indentation: copy the leading whitespace of the current line.
pub fn enter_key(doc: &mut Doc) {
    let a = doc.sel().0;
    let bs = byte_of_char(&doc.text, a);
    let line_start = doc.text[..bs].rfind('\n').map(|i| i + 1).unwrap_or(0);
    let indent: String = doc.text[line_start..bs].chars().take_while(|c| *c == ' ' || *c == '\t').collect();
    let mut ins = format!("\n{indent}");
    // After an opening brace, add one extra level like common editors.
    let before = doc.text[..bs].trim_end_matches([' ', '\t']);
    if before.ends_with('{') || before.ends_with(':') && doc.lang == crate::syntax::Lang::Python {
        ins.push_str(if indent.contains('\t') { "\t" } else { "    " });
    }
    insert_text(doc, &ins);
}

pub fn toggle_line_comment(doc: &mut Doc, force: Option<bool>) {
    let Some(prefix) = doc.lang.line_comment() else {
        return;
    };
    let p = prefix.to_owned();
    map_lines(doc, false, move |lines| {
        let all = lines.iter().filter(|l| !l.trim().is_empty()).all(|l| l.trim_start().starts_with(p.trim_end()));
        let comment = match force {
            Some(f) => f,
            None => !all,
        };
        lines
            .into_iter()
            .map(|l| {
                if l.trim().is_empty() {
                    return l;
                }
                let ws = l.len() - l.trim_start().len();
                if comment {
                    format!("{}{}{}", &l[..ws], p, &l[ws..])
                } else if let Some(r) = l[ws..].strip_prefix(p.as_str()) {
                    format!("{}{}", &l[..ws], r)
                } else if let Some(r) = l[ws..].strip_prefix(p.trim_end()) {
                    format!("{}{}", &l[..ws], r)
                } else {
                    l
                }
            })
            .collect()
    });
}

pub fn block_comment(doc: &mut Doc, add: bool) {
    let Some((open, close)) = doc.lang.block_comment() else {
        return;
    };
    if !doc.has_selection() {
        return;
    }
    let s = doc.selected_text();
    let (a, b) = doc.sel();
    let out = if add {
        format!("{open}{s}{close}")
    } else if s.starts_with(open) && s.ends_with(close) && s.len() >= open.len() + close.len() {
        s[open.len()..s.len() - close.len()].to_owned()
    } else {
        return;
    };
    let bs = byte_of_char(&doc.text, a);
    let be = byte_of_char(&doc.text, b);
    let n = out.chars().count();
    splice(doc, bs, be, &out, (a, a + n));
}

/// Replace line breaks inside the selection (or whole document) with a single space.
pub fn eol_to_space(doc: &mut Doc, trim: bool) {
    if doc.read_only {
        return;
    }
    let (bs, be) = if doc.has_selection() {
        let (a, b) = sel_bytes(doc);
        (a, b)
    } else {
        (0, doc.text.len())
    };
    let part = &doc.text[bs..be];
    let out = if trim { part.split('\n').map(str::trim).filter(|l| !l.is_empty()).collect::<Vec<_>>().join(" ") } else { part.replace('\n', " ") };
    let start = char_of_byte(&doc.text, bs);
    let sel = (start, start + out.chars().count());
    splice(doc, bs, be, &out, sel);
}

pub fn spaces_to_tabs_all(doc: &mut Doc, tab_size: usize) {
    map_lines(doc, true, move |lines| lines.into_iter().map(|l| l.replace(&" ".repeat(tab_size), "\t")).collect());
}

pub fn redact(doc: &mut Doc, dots: bool) {
    if doc.read_only || !doc.has_selection() {
        return;
    }
    let (a, b) = doc.sel();
    let out: String = doc.selected_text().chars().map(|c| if c == '\n' { c } else if dots { '\u{25CF}' } else { '\u{2588}' }).collect();
    let bs = byte_of_char(&doc.text, a);
    let be = byte_of_char(&doc.text, b);
    splice(doc, bs, be, &out, (a, b));
}

/// Column editor: insert `text` (or a number sequence) at the cursor's column on every selected line.
pub fn column_insert(doc: &mut Doc, f: impl Fn(usize) -> String) {
    if doc.read_only {
        return;
    }
    let (a, b) = doc.sel();
    let col = doc.line_col(doc.cursor.0).1 - 1;
    let first = doc.line_col(a).0 - 1;
    let last = doc.line_col(b).0 - 1;
    let mut lines: Vec<String> = doc.text.split('\n').map(str::to_owned).collect();
    for (k, ln) in (first..=last.min(lines.len() - 1)).enumerate() {
        let l = &mut lines[ln];
        let n = l.chars().count();
        if n < col {
            l.push_str(&" ".repeat(col - n));
        }
        let at = byte_of_char(l, col);
        l.insert_str(at, &f(k));
    }
    let t = lines.join("\n");
    let c = doc.cursor;
    doc.set_text(t, Some(c));
}

pub fn tabs_to_spaces(doc: &mut Doc, tab_size: usize) {
    if doc.read_only {
        return;
    }
    let t = doc.text.replace('\t', &" ".repeat(tab_size));
    let c = doc.cursor;
    doc.set_text(t, Some(c));
}

pub fn leading_spaces_to_tabs(doc: &mut Doc, tab_size: usize) {
    map_lines(doc, true, move |lines| {
        lines
            .into_iter()
            .map(|l| {
                let n = l.chars().take_while(|c| *c == ' ').count();
                let tabs = n / tab_size;
                format!("{}{}{}", "\t".repeat(tabs), " ".repeat(n % tab_size), &l[n..])
            })
            .collect()
    });
}

pub fn line_range_chars(doc: &Doc, line0: usize) -> (usize, usize) {
    let mut start = 0;
    let mut cur = 0;
    for (i, c) in doc.text.chars().enumerate() {
        if cur == line0 {
            break;
        }
        if c == '\n' {
            cur += 1;
            start = i + 1;
        }
    }
    let len = doc.text.chars().skip(start).take_while(|c| *c != '\n').count();
    (start, start + len)
}
