//! More commands: file management, marks, macros, tools, split view and the transient state they need.

use crate::app::*;
use crate::doc::{self, byte_of_char, char_of_byte, Doc, Encoding};
use crate::search;
use crate::text_ops;
use crate::tools;
use eframe::egui;
use std::path::PathBuf;
use std::sync::{Arc, Mutex};

#[derive(Clone)]
pub enum MacroStep {
    Text(String),
    Key(egui::Key),
    Cmd(Cmd),
}

#[derive(Default)]
pub struct Inc {
    pub open: bool,
    pub query: String,
    pub focus: bool,
    pub not_found: bool,
}

pub struct ColState {
    pub open: bool,
    pub number_mode: bool,
    pub text: String,
    pub initial: String,
    pub step: String,
    pub repeat: String,
    pub radix: u32,
    pub pad: bool,
}

pub struct FifState {
    pub open: bool,
    pub dir: String,
    pub filters: String,
    pub subdirs: bool,
    pub status: String,
}

#[derive(Default)]
pub struct RunState {
    pub open: bool,
    pub cmd: String,
    pub name: String,
    pub output: Arc<Mutex<String>>,
}

#[derive(Default)]
pub struct HashState {
    pub open: bool,
    pub kind: usize,
    pub input: String,
    pub result: String,
}

pub struct RangeState {
    pub open: bool,
    pub mode: u8,
    pub lo: String,
    pub hi: String,
}

pub struct Extras {
    pub clip_history: Vec<String>,
    pub closed: Vec<PathBuf>,
    pub inc: Inc,
    pub rec: Option<Vec<MacroStep>>,
    pub last_macro: Vec<MacroStep>,
    pub macros: Vec<(String, Vec<MacroStep>)>,
    pub macro_dialog: bool,
    pub macro_times: String,
    pub macro_to_end: bool,
    pub col: ColState,
    pub fif: FifState,
    pub run: RunState,
    pub hash: HashState,
    pub range: RangeState,
    pub rename: Option<String>,
    #[cfg(target_arch = "wasm32")]
    pub save_as: Option<(u64, String)>,
    pub view2: Option<u64>,
    pub postit: bool,
    pub postit_text: String,
    pub style_cfg: bool,
    pub shortcuts: bool,
    pub func_filter: String,
    pub func_sorted: bool,
    pub func_cache: Option<(u64, crate::syntax::Lang, Vec<(usize, String)>)>,
    pub scroll: (f32, f32, f32),
    pub doclist_sort: u8,
    pub last_monitor: f64,
    pub result_idx: usize,
    pub range_lock: Option<(usize, usize)>,
    pub char_page: u8,
}

impl Default for Extras {
    fn default() -> Self {
        Extras {
            clip_history: Vec::new(),
            closed: Vec::new(),
            inc: Inc::default(),
            rec: None,
            last_macro: Vec::new(),
            macros: Vec::new(),
            macro_dialog: false,
            macro_times: "2".into(),
            macro_to_end: false,
            col: ColState { open: false, number_mode: false, text: String::new(), initial: "1".into(), step: "1".into(), repeat: "1".into(), radix: 10, pad: false },
            fif: FifState { open: false, dir: String::new(), filters: "*.*".into(), subdirs: true, status: String::new() },
            run: RunState::default(),
            hash: HashState::default(),
            range: RangeState { open: false, mode: 0, lo: "0".into(), hi: "127".into() },
            rename: None,
            #[cfg(target_arch = "wasm32")]
            save_as: None,
            view2: None,
            postit: false,
            postit_text: String::new(),
            style_cfg: false,
            shortcuts: false,
            func_filter: String::new(),
            func_sorted: false,
            func_cache: None,
            scroll: (0.0, 1.0, 1.0),
            doclist_sort: 0,
            last_monitor: 0.0,
            result_idx: 0,
            range_lock: None,
            char_page: 0,
        }
    }
}

pub fn os_open(target: &str) {
    #[cfg(not(target_arch = "wasm32"))]
    {
        #[cfg(target_os = "macos")]
        let r = std::process::Command::new("open").arg(target).spawn();
        #[cfg(windows)]
        let r = std::process::Command::new("explorer").arg(target).spawn();
        #[cfg(all(unix, not(target_os = "macos")))]
        let r = std::process::Command::new("xdg-open").arg(target).spawn();
        let _ = r;
    }
    #[cfg(target_arch = "wasm32")]
    let _ = target;
}

pub fn word_at(d: &Doc) -> String {
    let c = d.cursor.0;
    let chars: Vec<char> = d.text.chars().collect();
    let is_w = |ch: char| ch.is_alphanumeric() || ch == '_';
    let mut a = c.min(chars.len());
    while a > 0 && is_w(chars[a - 1]) {
        a -= 1;
    }
    let mut b = c.min(chars.len());
    while b < chars.len() && is_w(chars[b]) {
        b += 1;
    }
    chars[a..b].iter().collect()
}

/// Lines that differ from the text as last loaded or saved.
pub fn changed_lines(d: &Doc) -> Vec<usize> {
    let Some(base) = &d.base_text else { return Vec::new() };
    if *base == d.text {
        return Vec::new();
    }
    let a: Vec<&str> = base.split('\n').collect();
    let b: Vec<&str> = d.text.split('\n').collect();
    let mut p = 0;
    while p < a.len() && p < b.len() && a[p] == b[p] {
        p += 1;
    }
    let mut sfx = 0;
    while sfx < a.len() - p && sfx < b.len() - p && a[a.len() - 1 - sfx] == b[b.len() - 1 - sfx] {
        sfx += 1;
    }
    (p..b.len() - sfx).collect()
}

pub fn after_save(d: &mut Doc) {
    let ch = changed_lines(d);
    d.saved_changes.extend(ch);
    d.base_text = Some(d.text.clone());
    d.change_cache = None;
}

pub fn glob_match(pat: &str, name: &str) -> bool {
    fn rec(p: &[char], n: &[char]) -> bool {
        match (p.first(), n.first()) {
            (None, None) => true,
            (Some('*'), _) => rec(&p[1..], n) || (!n.is_empty() && rec(p, &n[1..])),
            (Some('?'), Some(_)) => rec(&p[1..], &n[1..]),
            (Some(a), Some(b)) if a.eq_ignore_ascii_case(b) => rec(&p[1..], &n[1..]),
            _ => false,
        }
    }
    let p: Vec<char> = pat.chars().collect();
    let n: Vec<char> = name.chars().collect();
    rec(&p, &n)
}

impl NotepadApp {
    pub fn push_clip(&mut self, s: String) {
        if s.is_empty() {
            return;
        }
        self.ex.clip_history.retain(|c| *c != s);
        self.ex.clip_history.insert(0, s);
        self.ex.clip_history.truncate(30);
    }

    pub fn record_macro_step(&mut self, cmd: Cmd) {
        let skip = matches!(
            cmd,
            Cmd::MacroRecord | Cmd::MacroStop | Cmd::MacroPlay | Cmd::MacroRunMulti | Cmd::MacroSave | Cmd::MacroPlaySaved(_) | Cmd::New | Cmd::Open | Cmd::Save | Cmd::SaveAs | Cmd::SaveAll | Cmd::Close | Cmd::CloseAll | Cmd::Exit | Cmd::Activate(_) | Cmd::Undo | Cmd::Redo | Cmd::Preferences | Cmd::About
        );
        if skip {
            return;
        }
        if let Some(rec) = &mut self.ex.rec {
            rec.push(MacroStep::Cmd(cmd));
        }
    }

    pub fn play_macro(&mut self, ctx: &egui::Context, steps: &[MacroStep]) {
        for st in steps {
            match st {
                MacroStep::Text(t) => text_ops::insert_text(self.doc(), t),
                MacroStep::Key(k) => {
                    let d = self.doc();
                    let c = d.cursor.0;
                    let n = d.char_count();
                    match k {
                        egui::Key::Enter => text_ops::insert_text(d, "\n"),
                        egui::Key::Backspace => {
                            if d.has_selection() {
                                text_ops::insert_text(d, "");
                            } else if c > 0 {
                                d.cursor = (c - 1, c);
                                text_ops::insert_text(d, "");
                            }
                        }
                        egui::Key::Delete => {
                            if d.has_selection() {
                                text_ops::insert_text(d, "");
                            } else if c < n {
                                d.cursor = (c, c + 1);
                                text_ops::insert_text(d, "");
                            }
                        }
                        egui::Key::ArrowLeft | egui::Key::ArrowRight | egui::Key::Home | egui::Key::End => {
                            let target = match k {
                                egui::Key::ArrowLeft => c.saturating_sub(1),
                                egui::Key::ArrowRight => (c + 1).min(n),
                                egui::Key::Home => text_ops::line_range_chars(d, d.line_col(c).0 - 1).0,
                                _ => text_ops::line_range_chars(d, d.line_col(c).0 - 1).1,
                            };
                            d.cursor = (target, target);
                            d.pending_sel = Some((target, target));
                        }
                        _ => {}
                    }
                }
                MacroStep::Cmd(c) => self.run(ctx, *c),
            }
        }
    }

    pub fn complete_word(&mut self) {
        let d = self.doc();
        if d.read_only {
            return;
        }
        let c = d.cursor.0;
        let before: Vec<char> = d.text.chars().take(c).collect();
        let is_w = |ch: &char| ch.is_alphanumeric() || *ch == '_';
        let word_len = before.iter().rev().take_while(|ch| is_w(ch)).count();
        let word: String = before[before.len() - word_len..].iter().collect();
        let (orig, idx) = match d.complete.take() {
            Some((o, i, l)) if l == word_len && word.to_lowercase().starts_with(&o.to_lowercase()) => (o, i),
            _ => (word.clone(), 0),
        };
        if orig.is_empty() {
            return;
        }
        let mut cands: Vec<String> = tools::words(&d.text).into_iter().chain(crate::syntax::keywords(d.lang).into_iter().map(str::to_owned)).filter(|w| w.to_lowercase().starts_with(&orig.to_lowercase()) && *w != orig).collect();
        cands.sort();
        cands.dedup();
        if cands.is_empty() {
            return;
        }
        let pick = cands[idx % cands.len()].clone();
        let start_c = c - word_len;
        let bs = byte_of_char(&d.text, start_c);
        let be = byte_of_char(&d.text, c);
        let mut t = d.text.clone();
        t.replace_range(bs..be, &pick);
        let nc = start_c + pick.chars().count();
        let n = pick.chars().count();
        d.set_text(t, Some((nc, nc)));
        d.complete = Some((orig, idx + 1, n));
    }

    pub fn inc_find(&mut self, from_end: bool) {
        let q = self.ex.inc.query.clone();
        if q.is_empty() {
            self.ex.inc.not_found = false;
            return;
        }
        let opts = self.find.opts();
        let text = self.doc().text.clone();
        let (a, b) = self.doc().sel();
        let from = byte_of_char(&text, if from_end { b } else { a });
        let ms = search::find_all(&text, &q, opts);
        match search::next(&ms, from, true) {
            Some((s, e)) => {
                self.ex.inc.not_found = false;
                self.select_bytes(s, e);
            }
            None => self.ex.inc.not_found = true,
        }
    }

    pub fn find_in_files(&mut self) {
        #[cfg(not(target_arch = "wasm32"))]
        {
            let dir = PathBuf::from(self.ex.fif.dir.trim());
            if self.find.query.is_empty() || !dir.is_dir() {
                self.ex.fif.status = "Choose an existing folder and enter text to find".into();
                return;
            }
            let pats: Vec<String> = self.ex.fif.filters.split(|c| c == ';' || c == ' ').filter(|s| !s.is_empty()).map(str::to_owned).collect();
            let opts = self.find.opts();
            let q = self.find.query.clone();
            let mut hits = Vec::new();
            let mut files = 0;
            let mut stack = vec![dir];
            while let Some(d) = stack.pop() {
                let Ok(rd) = std::fs::read_dir(&d) else { continue };
                let mut entries: Vec<_> = rd.flatten().collect();
                entries.sort_by_key(|e| e.file_name());
                for e in entries {
                    let p = e.path();
                    let name = e.file_name().to_string_lossy().into_owned();
                    if p.is_dir() {
                        if self.ex.fif.subdirs && !name.starts_with('.') && name != "target" && name != "node_modules" {
                            stack.push(p);
                        }
                        continue;
                    }
                    if !pats.is_empty() && !pats.iter().any(|g| glob_match(g, &name)) {
                        continue;
                    }
                    let Ok(meta) = e.metadata() else { continue };
                    if meta.len() > 5_000_000 {
                        continue;
                    }
                    let Ok(bytes) = std::fs::read(&p) else { continue };
                    if bytes.iter().take(4096).any(|b| *b == 0) {
                        continue;
                    }
                    files += 1;
                    let (raw, _) = doc::decode(&bytes);
                    let text = doc::normalize(&raw);
                    for (s, en) in search::find_all(&text, &q, opts) {
                        let line = text[..s].matches('\n').count();
                        let ls = text[..s].rfind('\n').map(|x| x + 1).unwrap_or(0);
                        let le = text[s..].find('\n').map(|x| s + x).unwrap_or(text.len());
                        hits.push(Hit { doc_id: 0, title: p.to_string_lossy().into_owned(), line, text: text[ls..le].trim().to_owned(), start: 0, end: 0, path: Some(p.clone()) });
                        let _ = en;
                        if hits.len() >= 5000 {
                            break;
                        }
                    }
                    if hits.len() >= 5000 {
                        break;
                    }
                }
            }
            self.find.results_title = format!("Find in Files \"{}\": {} hits in {} files searched", q, hits.len(), files);
            self.ex.fif.status = format!("{} hit(s)", hits.len());
            self.find.results = hits;
            self.find.results_open = true;
        }
        #[cfg(target_arch = "wasm32")]
        {
            self.ex.fif.status = "Find in Files needs the desktop app".into();
        }
    }

    pub fn run_external(&mut self) {
        #[cfg(not(target_arch = "wasm32"))]
        {
            let d = self.doc();
            let path = d.path.clone();
            let word = word_at(d);
            let mut cmd = self.ex.run.cmd.clone();
            if let Some(p) = &path {
                let name = p.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default();
                cmd = cmd
                    .replace("$(FULL_CURRENT_PATH)", &p.to_string_lossy())
                    .replace("$(CURRENT_DIRECTORY)", &p.parent().map(|x| x.to_string_lossy().into_owned()).unwrap_or_default())
                    .replace("$(FILE_NAME)", &name)
                    .replace("$(NAME_PART)", &p.file_stem().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default())
                    .replace("$(EXT_PART)", &p.extension().map(|n| format!(".{}", n.to_string_lossy())).unwrap_or_default());
            }
            cmd = cmd.replace("$(CURRENT_WORD)", &word);
            let out = self.ex.run.output.clone();
            *out.lock().unwrap() = format!("> {cmd}\n");
            std::thread::spawn(move || {
                #[cfg(windows)]
                let r = std::process::Command::new("cmd").args(["/C", &cmd]).output();
                #[cfg(not(windows))]
                let r = std::process::Command::new("sh").args(["-c", &cmd]).output();
                let mut o = out.lock().unwrap();
                match r {
                    Ok(r) => {
                        o.push_str(&String::from_utf8_lossy(&r.stdout));
                        o.push_str(&String::from_utf8_lossy(&r.stderr));
                        o.push_str("\n[finished]");
                    }
                    Err(e) => o.push_str(&format!("Could not start: {e}")),
                }
            });
        }
        #[cfg(target_arch = "wasm32")]
        {
            *self.ex.run.output.lock().unwrap() = "Running programs needs the desktop app".into();
        }
    }

    pub fn poll_monitor(&mut self, ctx: &egui::Context) {
        let now = ctx.input(|i| i.time);
        if now - self.ex.last_monitor < 1.0 || !self.docs.iter().any(|d| d.monitor) {
            return;
        }
        self.ex.last_monitor = now;
        ctx.request_repaint_after(std::time::Duration::from_secs(1));
        for d in self.docs.iter_mut().filter(|d| d.monitor && !d.modified) {
            let Some(p) = d.path.clone() else { continue };
            let Ok(meta) = std::fs::metadata(&p) else { continue };
            let Ok(stamp) = meta.modified() else { continue };
            if d.disk_stamp != Some(stamp) {
                d.disk_stamp = Some(stamp);
                if let Ok(bytes) = std::fs::read(&p) {
                    let (raw, _) = doc::decode(&bytes);
                    d.text = doc::normalize(&raw);
                    d.base_text = Some(d.text.clone());
                    let n = d.char_count();
                    d.pending_sel = Some((n, n));
                    d.cursor = (n, n);
                    d.scroll_to = Some(n);
                }
            }
        }
    }

    fn select_chars(&mut self, a: usize, b: usize) {
        let d = self.doc();
        d.pending_sel = Some((a, b));
        d.cursor = (a, b);
        d.scroll_to = Some(b);
    }

    fn change_jump(&mut self, forward: bool) {
        let d = self.doc();
        let ch = changed_lines(d);
        let cur = d.line_col(d.cursor.0).0 - 1;
        let target = if forward { ch.iter().find(|l| **l > cur).or(ch.first()) } else { ch.iter().rev().find(|l| **l < cur).or(ch.last()) };
        if let Some(&l) = target {
            let c = text_ops::line_range_chars(d, l).0;
            self.select_chars(c, c);
        }
    }

    pub fn run_extra(&mut self, ctx: &egui::Context, cmd: Cmd) {
        match cmd {
            Cmd::OpenContainingFolder => {
                if let Some(dir) = self.doc().path.as_ref().and_then(|p| p.parent()).map(|p| p.to_string_lossy().into_owned()) {
                    os_open(&dir);
                }
            }
            Cmd::RenameFile => {
                let t = self.doc().title.clone();
                self.ex.rename = Some(t);
            }
            Cmd::MoveToTrash => {
                #[cfg(not(target_arch = "wasm32"))]
                if let Some(p) = self.doc().path.clone() {
                    match trash::delete(&p) {
                        Ok(()) => {
                            let i = self.active;
                            self.docs[i].path = None;
                            self.remove_doc(i);
                        }
                        Err(e) => self.find.status = format!("Could not move to the bin: {e}"),
                    }
                }
            }
            Cmd::SaveCopyAs => {
                #[cfg(not(target_arch = "wasm32"))]
                {
                    let bytes = self.doc().to_bytes();
                    if let Some(p) = rfd::FileDialog::new().set_file_name(self.doc().title.clone()).save_file() {
                        if let Err(e) = std::fs::write(p, bytes) {
                            self.find.status = format!("Save failed: {e}");
                        }
                    }
                }
                #[cfg(target_arch = "wasm32")]
                {
                    let i = self.active;
                    self.save_doc(i, false);
                }
            }
            Cmd::LoadSession => {
                #[cfg(not(target_arch = "wasm32"))]
                if let Some(p) = rfd::FileDialog::new().add_filter("Session", &["json"]).pick_file() {
                    if let Ok(s) = std::fs::read_to_string(p) {
                        if let Ok(list) = serde_json::from_str::<Vec<String>>(&s) {
                            for f in list {
                                self.open_path(PathBuf::from(f));
                            }
                        }
                    }
                }
            }
            Cmd::SaveSession => {
                #[cfg(not(target_arch = "wasm32"))]
                {
                    let list: Vec<String> = self.docs.iter().filter_map(|d| d.path.as_ref().map(|p| p.to_string_lossy().into_owned())).collect();
                    if let Some(p) = rfd::FileDialog::new().set_file_name("session.json").save_file() {
                        let _ = std::fs::write(p, serde_json::to_string_pretty(&list).unwrap_or_default());
                    }
                }
            }
            Cmd::RestoreClosed => {
                if let Some(p) = self.ex.closed.pop() {
                    self.open_path(p);
                }
            }
            Cmd::OpenAllRecent => {
                for r in self.settings.recent.clone() {
                    self.open_path(PathBuf::from(r));
                }
            }
            Cmd::CloseLeft => {
                let ids = self.docs.iter().take(self.active).map(|d| d.id).collect();
                self.request_close(ids);
            }
            Cmd::CloseUnchanged => {
                let ids = self.docs.iter().filter(|d| !d.modified).map(|d| d.id).collect();
                self.request_close(ids);
            }
            Cmd::CloseButPinned => {
                let ids = self.docs.iter().filter(|d| !d.pinned).map(|d| d.id).collect();
                self.request_close(ids);
            }
            Cmd::OpenDefaultViewer => {
                if let Some(p) = self.doc().path.clone() {
                    ctx.open_url(egui::OpenUrl::new_tab(format!("file://{}", p.to_string_lossy())));
                }
            }
            Cmd::OpenWorkspace => {
                #[cfg(not(target_arch = "wasm32"))]
                if let Some(p) = rfd::FileDialog::new().pick_folder() {
                    let s = p.to_string_lossy().into_owned();
                    if !self.settings.workspace.contains(&s) {
                        self.settings.workspace.push(s);
                    }
                    self.settings.show_workspace = true;
                }
            }
            Cmd::BeginEndSelect => {
                let d = self.doc();
                match d.anchor.take() {
                    None => d.anchor = Some(d.cursor.0),
                    Some(a) => {
                        let c = d.cursor.0;
                        d.pending_sel = Some((a, c));
                        d.cursor = (a, c);
                    }
                }
            }
            Cmd::SelectInBrackets => {
                let d = self.doc();
                let (a, b) = d.sel();
                let (ba, bb) = (byte_of_char(&d.text, a), byte_of_char(&d.text, b));
                if let Some((o, c)) = tools::enclosing_brackets(&d.text, ba, bb) {
                    let (ca, cb) = (char_of_byte(&d.text, o + 1), char_of_byte(&d.text, c));
                    self.select_chars(ca, cb);
                }
            }
            Cmd::GotoBrace => {
                let d = self.doc();
                let bc = byte_of_char(&d.text, d.cursor.0);
                if let Some((o, c)) = tools::matching_bracket(&d.text, bc) {
                    let here_open = bc == o || bc == o + 1;
                    let target = if here_open && !(bc == c || bc == c + 1) { c } else { o };
                    let t = char_of_byte(&d.text, target);
                    self.select_chars(t, t);
                }
            }
            Cmd::TrimEol(b) => text_ops::eol_to_space(self.doc(), b),
            Cmd::SpacesToTabsAll => {
                let t = self.settings.tab_size;
                text_ops::spaces_to_tabs_all(self.doc(), t)
            }
            Cmd::Redact(b) => text_ops::redact(self.doc(), b),
            Cmd::SearchWeb => {
                let d = self.doc();
                let q = if d.has_selection() { d.selected_text() } else { word_at(d) };
                if !q.is_empty() {
                    let url = self.settings.search_engine.replace("$(CURRENT_WORD)", &tools::url_encode(&q));
                    ctx.open_url(egui::OpenUrl::new_tab(url));
                }
            }
            Cmd::OpenSelectedFile => {
                let d = self.doc();
                let q = if d.has_selection() { d.selected_text() } else { word_at(d) };
                let mut p = PathBuf::from(q.trim());
                if p.is_relative() {
                    if let Some(dir) = d.path.as_ref().and_then(|x| x.parent()) {
                        p = dir.join(p);
                    }
                }
                if p.is_file() {
                    self.open_path(p);
                } else {
                    self.find.status = "Open File: no such file".into();
                }
            }
            Cmd::DateCustom => {
                let s = chrono::Local::now().format(&self.settings.date_format).to_string();
                text_ops::insert_text(self.doc(), &s);
            }
            Cmd::CopyAllNames => {
                let s: Vec<String> = self.docs.iter().map(|d| d.title.clone()).collect();
                ctx.copy_text(s.join("\n"));
            }
            Cmd::CopyAllPaths => {
                let s: Vec<String> = self.docs.iter().map(|d| d.path.as_ref().map(|p| p.to_string_lossy().into_owned()).unwrap_or_else(|| d.title.clone())).collect();
                ctx.copy_text(s.join("\n"));
            }
            Cmd::ReadOnlyAll(v) => {
                for d in &mut self.docs {
                    d.read_only = v;
                }
            }
            Cmd::ColumnEditor => self.ex.col.open = true,
            Cmd::WordComplete => self.complete_word(),
            Cmd::IncrementalSearch => {
                self.ex.inc.open = true;
                self.ex.inc.focus = true;
            }
            Cmd::SelectFindNext | Cmd::SelectFindPrev => {
                let d = self.doc();
                let q = if d.has_selection() { d.selected_text() } else { word_at(d) };
                if !q.is_empty() && !q.contains('\n') {
                    // Back up to the start of the word so the first hit is the next one.
                    self.find.query = q;
                    self.find.status.clear();
                    self.find_step(cmd == Cmd::SelectFindNext);
                }
            }
            Cmd::FindInFiles => {
                if self.ex.fif.dir.is_empty() {
                    self.ex.fif.dir = self.doc().path.as_ref().and_then(|p| p.parent()).map(|p| p.to_string_lossy().into_owned()).unwrap_or_default();
                }
                let d = self.doc();
                if d.has_selection() && !d.selected_text().contains('\n') {
                    self.find.query = d.selected_text();
                }
                self.ex.fif.open = true;
            }
            Cmd::NextResult | Cmd::PrevResult => {
                let n = self.find.results.len();
                if n > 0 {
                    let i = if cmd == Cmd::NextResult { (self.ex.result_idx + 1) % n } else { (self.ex.result_idx + n - 1) % n };
                    self.goto_hit(i);
                }
            }
            Cmd::FindCharsInRange => self.ex.range.open = true,
            Cmd::MarkDialog => {
                self.find.tab = FindTab::Mark;
                self.find.open = true;
                self.find.focus = true;
            }
            Cmd::MarkStyle(n) => {
                let d = self.doc();
                let q = if d.has_selection() { d.selected_text() } else { word_at(d) };
                if !q.is_empty() && !q.contains('\n') {
                    d.marks.push((n, q, false, true, false));
                }
            }
            Cmd::ClearMarkStyle(n) => self.doc().marks.retain(|m| m.0 != n),
            Cmd::ClearAllMarks => self.doc().marks.clear(),
            Cmd::CutBookmarked | Cmd::CopyBookmarked => {
                self.run(ctx, Cmd::CopyBookmarked);
                if cmd == Cmd::CutBookmarked {
                    self.run(ctx, Cmd::DeleteBookmarked);
                }
            }
            Cmd::PasteBookmarked => {
                #[cfg(not(target_arch = "wasm32"))]
                if let Ok(mut cb) = arboard::Clipboard::new() {
                    if let Ok(t) = cb.get_text() {
                        let t = doc::normalize(&t);
                        let d = self.doc();
                        let lines: Vec<String> = d.text.split('\n').enumerate().map(|(i, l)| if d.bookmarks.contains(&i) { t.trim_end_matches('\n').to_owned() } else { l.to_owned() }).collect();
                        let nt = lines.join("\n");
                        let c = d.cursor;
                        d.set_text(nt, Some(c));
                    }
                }
            }
            Cmd::RemoveNonBookmarked => {
                let d = self.doc();
                if d.read_only {
                    return;
                }
                let t: Vec<&str> = d.text.split('\n').enumerate().filter(|(i, _)| d.bookmarks.contains(i)).map(|(_, l)| l).collect();
                let n = t.len();
                let t = t.join("\n");
                d.bookmarks = (0..n).collect();
                d.set_text(t, Some((0, 0)));
            }
            Cmd::NextChange => self.change_jump(true),
            Cmd::PrevChange => self.change_jump(false),
            Cmd::ClearChanges => {
                let d = self.doc();
                d.base_text = Some(d.text.clone());
                d.saved_changes.clear();
                d.change_cache = None;
            }
            Cmd::IndentGuides => self.settings.indent_guides = !self.settings.indent_guides,
            Cmd::WrapSymbol => self.settings.wrap_symbol = !self.settings.wrap_symbol,
            Cmd::ChangeMargin => self.settings.change_margin = !self.settings.change_margin,
            Cmd::AutoClose => self.settings.auto_close = !self.settings.auto_close,
            Cmd::AlwaysOnTop => {
                self.settings.always_on_top = !self.settings.always_on_top;
                ctx.send_viewport_cmd(egui::ViewportCommand::WindowLevel(if self.settings.always_on_top { egui::WindowLevel::AlwaysOnTop } else { egui::WindowLevel::Normal }));
            }
            Cmd::ToggleDocMap => self.settings.show_doc_map = !self.settings.show_doc_map,
            Cmd::ToggleFuncList => self.settings.show_func_list = !self.settings.show_func_list,
            Cmd::ToggleDocList => self.settings.show_doc_list = !self.settings.show_doc_list,
            Cmd::ToggleWorkspace => self.settings.show_workspace = !self.settings.show_workspace,
            Cmd::ToggleClip => self.settings.show_clip = !self.settings.show_clip,
            Cmd::ToggleChar => self.settings.show_char = !self.settings.show_char,
            Cmd::PostIt => self.ex.postit = !self.ex.postit,
            Cmd::CloneToOtherView => {
                let id = self.doc().id;
                self.ex.view2 = Some(id);
            }
            Cmd::CloseOtherView => self.ex.view2 = None,
            Cmd::MoveTabFwd => {
                if self.active + 1 < self.docs.len() {
                    self.docs.swap(self.active, self.active + 1);
                    self.active += 1;
                }
            }
            Cmd::MoveTabBack => {
                if self.active > 0 {
                    self.docs.swap(self.active, self.active - 1);
                    self.active -= 1;
                }
            }
            Cmd::TabFirst => self.active = 0,
            Cmd::TabLast => self.active = self.docs.len() - 1,
            Cmd::TabN(n) => {
                if (n as usize) < self.docs.len() {
                    self.active = n as usize;
                }
            }
            Cmd::TabColor(c) => self.doc().color = c,
            Cmd::PinTab => {
                let d = self.doc();
                d.pinned = !d.pinned;
            }
            Cmd::Monitoring => {
                let d = self.doc();
                d.monitor = !d.monitor;
                d.disk_stamp = None;
            }
            Cmd::Reinterpret(enc) => {
                let d = self.doc();
                let bytes = doc::encode(&doc::apply_eol(&d.text, d.eol), d.encoding);
                let (raw, _) = doc::decode(&bytes);
                let _ = raw;
                let raw = match d.encoding {
                    Encoding::Utf8Bom | Encoding::Utf16Le | Encoding::Utf16Be => doc::decode_as(&bytes[if d.encoding == Encoding::Utf8Bom { 3 } else { 2 }..], enc),
                    _ => doc::decode_as(&bytes, enc),
                };
                d.eol = doc::detect_eol(&raw);
                d.text = doc::normalize(&raw);
                d.encoding = enc;
            }
            Cmd::HashDialog => self.ex.hash.open = true,
            Cmd::MacroRecord => {
                self.ex.rec = Some(Vec::new());
                self.focus_editor = true;
            }
            Cmd::MacroStop => {
                if let Some(r) = self.ex.rec.take() {
                    self.ex.last_macro = r;
                }
            }
            Cmd::MacroPlay => {
                let steps = self.ex.last_macro.clone();
                self.play_macro(ctx, &steps);
            }
            Cmd::MacroRunMulti => self.ex.macro_dialog = true,
            Cmd::MacroSave => {
                if !self.ex.last_macro.is_empty() {
                    let name = format!("Macro {}", self.ex.macros.len() + 1);
                    self.ex.macros.push((name, self.ex.last_macro.clone()));
                }
            }
            Cmd::MacroPlaySaved(i) => {
                if let Some((_, steps)) = self.ex.macros.get(i).cloned() {
                    self.play_macro(ctx, &steps);
                }
            }
            Cmd::RunDialog => self.ex.run.open = true,
            Cmd::RunSaved(i) => {
                if let Some((_, c)) = self.settings.run_cmds.get(i).cloned() {
                    self.ex.run.cmd = c;
                    self.run_external();
                    self.ex.run.open = true;
                }
            }
            Cmd::Theme(i) => {
                self.settings.theme = i;
                self.settings.dark = crate::syntax::THEMES[i.min(crate::syntax::THEMES.len() - 1)].dark;
            }
            Cmd::StyleConfig => self.ex.style_cfg = true,
            Cmd::ShortcutList => self.ex.shortcuts = true,
            _ => {}
        }
    }
}
