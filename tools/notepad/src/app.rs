//! Application state, commands and file / search operations.

use crate::doc::{self, byte_of_char, char_of_byte, hash_str, Doc, Encoding, Eol};
use crate::search::{self, Opts};
use crate::syntax::Lang;
use crate::text_ops::{self, CaseMode, SortMode, TrimMode};
use eframe::egui;
use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use std::sync::{Arc, Mutex};

#[derive(Clone, Serialize, Deserialize)]
#[serde(default)]
pub struct Settings {
    pub dark: bool,
    pub wrap: bool,
    pub line_numbers: bool,
    pub whitespace: bool,
    pub eol_marks: bool,
    pub font_size: f32,
    pub tab_size: usize,
    pub use_spaces: bool,
    pub auto_indent: bool,
    pub highlight_line: bool,
    pub show_toolbar: bool,
    pub show_status: bool,
    pub show_tabs: bool,
    pub recent: Vec<String>,
    pub theme: usize,
    pub indent_guides: bool,
    pub wrap_symbol: bool,
    pub auto_close: bool,
    pub always_on_top: bool,
    pub change_margin: bool,
    pub show_doc_map: bool,
    pub show_func_list: bool,
    pub show_doc_list: bool,
    pub show_workspace: bool,
    pub show_clip: bool,
    pub show_char: bool,
    pub workspace: Vec<String>,
    pub date_format: String,
    pub search_engine: String,
    pub run_cmds: Vec<(String, String)>,
}

impl Default for Settings {
    fn default() -> Self {
        Settings {
            dark: true,
            wrap: false,
            line_numbers: true,
            whitespace: false,
            eol_marks: false,
            font_size: 14.0,
            tab_size: 4,
            use_spaces: false,
            auto_indent: true,
            highlight_line: true,
            show_toolbar: true,
            show_status: true,
            show_tabs: true,
            recent: Vec::new(),
            theme: 0,
            indent_guides: true,
            wrap_symbol: false,
            auto_close: false,
            always_on_top: false,
            change_margin: true,
            show_doc_map: false,
            show_func_list: false,
            show_doc_list: false,
            show_workspace: false,
            show_clip: false,
            show_char: false,
            workspace: Vec::new(),
            date_format: "%Y-%m-%d %H:%M:%S".into(),
            search_engine: "https://www.google.com/search?q=$(CURRENT_WORD)".into(),
            run_cmds: Vec::new(),
        }
    }
}

#[derive(Clone, Copy, PartialEq)]
pub enum Cmd {
    New,
    Open,
    Save,
    SaveAs,
    SaveAll,
    Close,
    CloseAll,
    CloseOthers,
    CloseToRight,
    Reload,
    Exit,
    Undo,
    Redo,
    Cut,
    Copy,
    Paste,
    Delete,
    SelectAll,
    DupLine,
    DelLine,
    MoveUp,
    MoveDown,
    JoinLines,
    SplitLines,
    BlankAbove,
    BlankBelow,
    Case(CaseMode2),
    Sort(SortMode),
    RemoveDup,
    RemoveConsecDup,
    RemoveEmpty,
    RemoveBlank,
    Trim(TrimMode2),
    Indent,
    Unindent,
    ToggleComment,
    BlockComment,
    BlockUncomment,
    TabsToSpaces,
    SpacesToTabs,
    SetEol(Eol),
    SetEnc(Encoding),
    SetLang(Lang),
    Find,
    Replace,
    FindInDocs,
    FindNext,
    FindPrev,
    GotoLine,
    ToggleBookmark,
    NextBookmark,
    PrevBookmark,
    ClearBookmarks,
    CopyBookmarked,
    DeleteBookmarked,
    InverseBookmarks,
    ToggleWrap,
    ToggleLineNumbers,
    ToggleWhitespace,
    ToggleEolMarks,
    ZoomIn,
    ZoomOut,
    ZoomReset,
    Fullscreen,
    DistractionFree,
    ToggleDark,
    ToggleToolbar,
    ToggleStatus,
    ToggleTabs,
    NextTab,
    PrevTab,
    Activate(usize),
    Preferences,
    About,
    Summary,
    DateShort,
    DateLong,
    CopyPath,
    CopyName,
    CopyDir,
    ToggleReadOnly,
    OpenRecent(usize),
    ClearRecent,
    ShowResults,
    // File
    OpenContainingFolder,
    RenameFile,
    MoveToTrash,
    SaveCopyAs,
    LoadSession,
    SaveSession,
    RestoreClosed,
    OpenAllRecent,
    CloseLeft,
    CloseUnchanged,
    CloseButPinned,
    OpenDefaultViewer,
    OpenWorkspace,
    // Edit
    BeginEndSelect,
    SelectInBrackets,
    GotoBrace,
    TrimEol(bool),
    SpacesToTabsAll,
    Redact(bool),
    SearchWeb,
    OpenSelectedFile,
    DateCustom,
    CopyAllNames,
    CopyAllPaths,
    ReadOnlyAll(bool),
    ColumnEditor,
    WordComplete,
    // Search
    IncrementalSearch,
    SelectFindNext,
    SelectFindPrev,
    FindInFiles,
    NextResult,
    PrevResult,
    FindCharsInRange,
    MarkDialog,
    MarkStyle(u8),
    ClearMarkStyle(u8),
    ClearAllMarks,
    CutBookmarked,
    PasteBookmarked,
    RemoveNonBookmarked,
    NextChange,
    PrevChange,
    ClearChanges,
    // View
    IndentGuides,
    WrapSymbol,
    AlwaysOnTop,
    ToggleDocMap,
    ToggleFuncList,
    ToggleDocList,
    ToggleWorkspace,
    ToggleClip,
    ToggleChar,
    PostIt,
    CloneToOtherView,
    CloseOtherView,
    MoveTabFwd,
    MoveTabBack,
    TabFirst,
    TabLast,
    TabN(u8),
    TabColor(u8),
    PinTab,
    Monitoring,
    ChangeMargin,
    // Encoding / tools / macros / run / settings
    Reinterpret(Encoding),
    HashDialog,
    MacroRecord,
    MacroStop,
    MacroPlay,
    MacroRunMulti,
    MacroSave,
    MacroPlaySaved(usize),
    RunDialog,
    RunSaved(usize),
    Theme(usize),
    StyleConfig,
    ShortcutList,
    AutoClose,
}

// Serde-free wrappers so `Cmd` can stay `Copy + PartialEq`.
#[derive(Clone, Copy, PartialEq)]
pub enum CaseMode2 {
    Upper,
    Lower,
    Proper,
    ProperBlend,
    Sentence,
    SentenceBlend,
    Invert,
    Random,
}
#[derive(Clone, Copy, PartialEq)]
pub enum TrimMode2 {
    Trailing,
    Leading,
    Both,
}

#[derive(Clone, Copy, PartialEq, Eq)]
pub enum FindTab {
    Find,
    Replace,
    InDocs,
    Mark,
}

pub struct Hit {
    pub doc_id: u64,
    pub title: String,
    pub line: usize,
    pub text: String,
    pub start: usize,
    pub end: usize,
    pub path: Option<PathBuf>,
}

pub struct FindState {
    pub open: bool,
    pub tab: FindTab,
    pub query: String,
    pub replace: String,
    pub match_case: bool,
    pub whole_word: bool,
    pub regex: bool,
    pub extended: bool,
    pub dotall: bool,
    pub backward: bool,
    pub in_selection: bool,
    pub bookmark_line: bool,
    pub wrap: bool,
    pub focus: bool,
    pub status: String,
    pub results: Vec<Hit>,
    pub results_title: String,
    pub results_open: bool,
}

impl FindState {
    pub fn opts(&self) -> Opts {
        Opts { match_case: self.match_case, whole_word: self.whole_word, regex: self.regex, extended: self.extended, dotall: self.dotall }
    }
}

pub struct GotoState {
    pub open: bool,
    pub by_offset: bool,
    pub input: String,
    pub focus: bool,
}

pub struct Incoming {
    pub name: String,
    pub bytes: Vec<u8>,
}

pub struct Shot {
    pub path: String,
    pub frame: u32,
    pub requested: bool,
    pub done: Arc<std::sync::atomic::AtomicBool>,
}

pub struct NotepadApp {
    pub docs: Vec<Doc>,
    pub active: usize,
    pub next_id: u64,
    pub next_new: u32,
    pub settings: Settings,
    pub find: FindState,
    pub goto: GotoState,
    pub close_queue: Vec<u64>,
    pub confirm_close: Option<u64>,
    pub show_prefs: bool,
    pub show_about: bool,
    pub show_summary: bool,
    pub fullscreen: bool,
    pub distraction: bool,
    pub inbox: Arc<Mutex<Vec<Incoming>>>,
    pub shot: Option<Shot>,
    pub last_title: String,
    pub applied_theme: Option<usize>,
    pub focus_editor: bool,
    pub ex: crate::app2::Extras,
}

impl NotepadApp {
    pub fn new(cc: &eframe::CreationContext<'_>, shot: Option<String>, files: Vec<String>) -> Self {
        let _ = crate::CTX.set(cc.egui_ctx.clone());
        crate::ui::install_fonts(&cc.egui_ctx);
        let mut app = NotepadApp {
            docs: Vec::new(),
            active: 0,
            next_id: 1,
            next_new: 1,
            settings: Settings::default(),
            find: FindState {
                open: false,
                tab: FindTab::Find,
                query: String::new(),
                replace: String::new(),
                match_case: false,
                whole_word: false,
                regex: false,
                extended: false,
                dotall: false,
                backward: false,
                in_selection: false,
                bookmark_line: true,
                wrap: true,
                focus: false,
                status: String::new(),
                results: Vec::new(),
                results_title: String::new(),
                results_open: false,
            },
            goto: GotoState { open: false, by_offset: false, input: String::new(), focus: false },
            close_queue: Vec::new(),
            confirm_close: None,
            show_prefs: false,
            show_about: false,
            show_summary: false,
            fullscreen: false,
            distraction: false,
            inbox: Arc::new(Mutex::new(Vec::new())),
            shot: shot.map(|path| Shot { path, frame: 0, requested: false, done: Arc::new(std::sync::atomic::AtomicBool::new(false)) }),
            last_title: String::new(),
            applied_theme: None,
            focus_editor: true,
            ex: Default::default(),
        };
        cc.egui_ctx.options_mut(|o| o.zoom_with_keyboard = false);
        if app.shot.is_none() {
            if let Some(st) = cc.storage {
                if let Some(s) = st.get_string("settings").and_then(|s| serde_json::from_str::<Settings>(&s).ok()) {
                    app.settings = s;
                }
                if restore_session() {
                if let Some(s) = st.get_string("docs").and_then(|s| serde_json::from_str::<Vec<Doc>>(&s).ok()) {
                    app.docs = s;
                }
                if let Some(s) = st.get_string("session").and_then(|s| serde_json::from_str::<(usize, u64, u32)>(&s).ok()) {
                    app.active = s.0;
                    app.next_id = s.1;
                    app.next_new = s.2;
                }
                app.renumber_new_tabs();
                }
            }
        }
        if app.shot.is_some() {
            app.load_samples();
        }
        for f in files {
            app.open_path(PathBuf::from(f));
        }
        if app.docs.is_empty() {
            app.new_doc();
        }
        app.active = app.active.min(app.docs.len() - 1);
        app
    }

    fn load_samples(&mut self) {
        let rust = "// A small Rust program\nuse std::collections::HashMap;\n\n/// Counts how many times each word appears.\nfn word_count(text: &str) -> HashMap<String, usize> {\n    let mut counts = HashMap::new();\n    for word in text.split_whitespace() {\n        *counts.entry(word.to_lowercase()).or_insert(0) += 1;\n    }\n    counts\n}\n\nfn main() {\n    let text = \"the quick brown fox jumps over the lazy dog\";\n    let counts = word_count(text);\n    for (word, n) in &counts {\n        println!(\"{word}: {n}\");\n    }\n    /* 42 words at most */\n    let limit = 42;\n    assert!(counts.len() < limit);\n}\n";
        let md = "# Shopping list\n\n- apples\n- bread\n- coffee\n\n> Remember the reusable bags.\n";
        let html = "<!DOCTYPE html>\n<html lang=\"en\">\n  <body class=\"home\">\n    <h1>Hello</h1>\n    <!-- a comment -->\n  </body>\n</html>\n";
        for (name, text) in [("main.rs", rust), ("list.md", md), ("index.html", html)] {
            let mut d = Doc::from_bytes(self.next_id, name.to_owned(), None, text.as_bytes());
            self.next_id += 1;
            d.bookmarks.insert(4);
            self.docs.push(d);
        }
        self.docs[0].eol = Eol::Crlf;
        self.active = 0;
    }

    /// The number of an automatically named tab: `new` is 1, `new 2` is 2; `None` for any other
    /// name or a tab that is a file on disk.
    fn new_number(d: &Doc) -> Option<u32> {
        if d.path.is_some() {
            return None;
        }
        match d.title.strip_prefix("new") {
            Some("") => Some(1),
            Some(rest) => rest.strip_prefix(' ').and_then(|n| n.parse::<u32>().ok()).filter(|n| *n >= 1),
            None => None,
        }
    }

    /// The name for a new tab: `new` while no other tab has an automatic name, otherwise the lowest
    /// free number (`new 2`, `new 3`, …), so closed or renamed tabs free their numbers again.
    fn next_new_title(&self) -> String {
        let used: std::collections::HashSet<u32> = self.docs.iter().filter_map(Self::new_number).collect();
        let n = (1..).find(|n| !used.contains(n)).unwrap_or(1);
        if n == 1 { "new".to_owned() } else { format!("new {n}") }
    }

    /// When a single automatically named tab is left (after closing or renaming the others), it is
    /// just `new` again.
    pub fn renumber_new_tabs(&mut self) {
        let auto: Vec<usize> = (0..self.docs.len()).filter(|i| Self::new_number(&self.docs[*i]).is_some()).collect();
        if let [only] = auto.as_slice() {
            self.docs[*only].title = "new".to_owned();
        }
    }

    pub fn new_doc(&mut self) {
        let mut d = Doc::new(self.next_id, self.next_new_title());
        self.next_id += 1;
        d.eol = Eol::native();
        #[cfg(target_arch="wasm32")]
        if let Some(v)=web_settings() {
            d.eol=match v["noteEol"].as_str(){Some("CRLF")=>Eol::Crlf,Some("LF")=>Eol::Lf,_=>d.eol};
            d.encoding=match v["noteEncoding"].as_str(){Some("UTF-8 BOM")=>Encoding::Utf8Bom,Some("UTF-16 LE")=>Encoding::Utf16Le,Some("UTF-16 BE")=>Encoding::Utf16Be,_=>Encoding::Utf8};
        }
        self.docs.push(d);
        self.active = self.docs.len() - 1;
        self.focus_editor = true;
    }

    pub fn doc(&mut self) -> &mut Doc {
        let i = self.active.min(self.docs.len() - 1);
        &mut self.docs[i]
    }

    pub fn open_bytes(&mut self, name: String, path: Option<PathBuf>, bytes: &[u8]) {
        if let Some(p) = &path {
            if let Some(i) = self.docs.iter().position(|d| d.path.as_ref() == Some(p)) {
                self.active = i;
                return;
            }
        }
        let d = Doc::from_bytes(self.next_id, name, path.clone(), bytes);
        self.next_id += 1;
        // Opening a file replaces an untouched, empty "new" tab like Notepad++ does.
        if self.docs.len() == 1 && self.docs[0].path.is_none() && !self.docs[0].modified && self.docs[0].text.is_empty() {
            self.docs.clear();
        }
        self.docs.push(d);
        self.active = self.docs.len() - 1;
        self.focus_editor = true;
        if let Some(p) = path {
            self.add_recent(&p);
        }
    }

    fn add_recent(&mut self, p: &std::path::Path) {
        let s = p.to_string_lossy().into_owned();
        self.settings.recent.retain(|r| *r != s);
        self.settings.recent.insert(0, s);
        self.settings.recent.truncate(10);
    }

    pub fn open_path(&mut self, p: PathBuf) {
        match std::fs::read(&p) {
            Ok(bytes) => {
                let name = p.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_else(|| "file".into());
                self.open_bytes(name, Some(p), &bytes);
            }
            Err(e) => self.find.status = format!("Could not open file: {e}"),
        }
    }

    pub fn open_dialog(&mut self, ctx: &egui::Context) {
        #[cfg(not(target_arch = "wasm32"))]
        {
            let _ = ctx;
            if let Some(paths) = rfd::FileDialog::new().pick_files() {
                for p in paths {
                    self.open_path(p);
                }
            }
        }
        #[cfg(target_arch = "wasm32")]
        {
            let inbox = self.inbox.clone();
            let ctx = ctx.clone();
            wasm_bindgen_futures::spawn_local(async move {
                if let Some(files) = rfd::AsyncFileDialog::new().pick_files().await {
                    for f in files {
                        let bytes = f.read().await;
                        inbox.lock().unwrap().push(Incoming { name: f.file_name(), bytes });
                    }
                    ctx.request_repaint();
                }
            });
        }
    }

    /// Returns true when the document was saved (or downloaded in the browser).
    pub fn save_doc(&mut self, idx: usize, save_as: bool) -> bool {
        #[cfg(not(target_arch = "wasm32"))]
        {
            let mut path = self.docs[idx].path.clone();
            if path.is_none() || save_as {
                let mut dlg = rfd::FileDialog::new().set_file_name(self.docs[idx].title.clone());
                if let Some(p) = &path {
                    if let Some(dir) = p.parent() {
                        dlg = dlg.set_directory(dir);
                    }
                }
                path = dlg.save_file();
            }
            let Some(p) = path else { return false };
            if let Err(e) = std::fs::write(&p, self.docs[idx].to_bytes()) {
                self.find.status = format!("Save failed: {e}");
                return false;
            }
            let name = p.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default();
            self.add_recent(&p);
            let d = &mut self.docs[idx];
            if d.lang == Lang::Plain || save_as {
                let ext = name.rsplit('.').next().filter(|e| *e != name).unwrap_or("");
                let l = Lang::from_ext(ext);
                if l != Lang::Plain || save_as {
                    d.lang = l;
                }
            }
            d.title = name;
            d.path = Some(p);
            d.modified = false;
            crate::app2::after_save(d);
            true
        }
        #[cfg(target_arch = "wasm32")]
        {
            let d = &mut self.docs[idx];
            if save_as {
                let Some(name) = web_sys::window().and_then(|window| {
                    window.prompt_with_message_and_default("Save as", &d.title).ok().flatten()
                }) else { return false };
                let name = name.trim();
                if name.is_empty() { return false; }
                d.title = name.to_owned();
            }
            crate::web::download(&d.title, &d.to_bytes());
            d.modified = false;
            crate::app2::after_save(d);
            true
        }
    }

    pub fn save_all(&mut self) {
        for i in 0..self.docs.len() {
            if self.docs[i].modified {
                self.save_doc(i, false);
            }
        }
    }

    pub fn request_close(&mut self, ids: Vec<u64>) {
        self.close_queue.extend(ids);
    }

    /// Process queued tab closes; asks about unsaved ones one at a time.
    pub fn pump_closes(&mut self) {
        while self.confirm_close.is_none() {
            let Some(id) = self.close_queue.first().copied() else { break };
            self.close_queue.remove(0);
            let Some(i) = self.docs.iter().position(|d| d.id == id) else { continue };
            if self.docs[i].modified {
                self.confirm_close = Some(id);
                self.active = i;
            } else {
                self.remove_doc(i);
            }
        }
    }

    pub fn remove_doc(&mut self, i: usize) {
        if let Some(p) = self.docs[i].path.clone() {
            self.ex.closed.push(p);
        }
        self.docs.remove(i);
        if self.docs.is_empty() {
            self.new_doc();
        }
        self.renumber_new_tabs();
        if self.active >= self.docs.len() || (self.active > i) {
            self.active = self.active.saturating_sub(1).min(self.docs.len() - 1);
        }
        self.focus_editor = true;
    }

    pub fn reload(&mut self) {
        let i = self.active;
        if let Some(p) = self.docs[i].path.clone() {
            if let Ok(bytes) = std::fs::read(&p) {
                let (raw, enc) = doc::decode(&bytes);
                let d = &mut self.docs[i];
                d.eol = doc::detect_eol(&raw);
                d.text = doc::normalize(&raw);
                d.encoding = enc;
                d.modified = false;
                d.cursor = (0, 0);
                d.pending_sel = Some((0, 0));
            }
        }
    }

    // ---- searching -------------------------------------------------------------------

    pub fn matches_in(&self, text: &str) -> Vec<(usize, usize)> {
        let mut v = search::find_all(text, &self.find.query, self.find.opts());
        if self.find.in_selection {
            if let Some((a, b)) = self.ex.range_lock {
                v.retain(|m| m.0 >= a && m.1 <= b);
            }
        }
        v
    }

    pub fn select_bytes(&mut self, a: usize, b: usize) {
        let d = self.doc();
        let ca = char_of_byte(&d.text, a);
        let cb = char_of_byte(&d.text, b);
        d.pending_sel = Some((ca, cb));
        d.cursor = (ca, cb);
        d.scroll_to = Some(cb);
    }

    pub fn find_step(&mut self, forward: bool) {
        if self.find.query.is_empty() {
            self.find.open = true;
            self.find.focus = true;
            return;
        }
        if let Err(e) = search::build(&self.find.query, self.find.opts()) {
            self.find.status = format!("Invalid expression: {e}");
            return;
        }
        let text = self.doc().text.clone();
        let (a, b) = self.doc().sel();
        let (ba, bb) = (byte_of_char(&text, a), byte_of_char(&text, b));
        let ms = self.matches_in(&text);
        let wrap = self.find.wrap;
        let hit = if forward { search::next(&ms, bb, wrap) } else { search::prev(&ms, ba, wrap) };
        match hit {
            Some((s, e)) => {
                let wrapped = if forward { s < bb } else { e > ba };
                self.select_bytes(s, e);
                self.find.status = if wrapped { "Find: reached end of document, continued from the other end".into() } else { String::new() };
            }
            None => self.find.status = "Find: Can't find the text".into(),
        }
    }

    pub fn replace_current(&mut self) {
        let text = self.doc().text.clone();
        let (a, b) = self.doc().sel();
        let (ba, bb) = (byte_of_char(&text, a), byte_of_char(&text, b));
        let ms = self.matches_in(&text);
        if ms.iter().any(|m| *m == (ba, bb)) && !self.doc().read_only {
            let rep = search::replace_one(&text[ba..bb], &self.find.query, &self.find.replace, self.find.opts());
            let mut t = text.clone();
            t.replace_range(ba..bb, &rep);
            let c = a + rep.chars().count();
            self.doc().set_text(t, Some((c, c)));
        }
        self.find_step(true);
    }

    pub fn replace_all(&mut self, all_docs: bool) {
        let (q, r, o) = (self.find.query.clone(), self.find.replace.clone(), self.find.opts());
        let mut total = 0;
        let range: Vec<usize> = if all_docs { (0..self.docs.len()).collect() } else { vec![self.active] };
        for i in range {
            if self.docs[i].read_only {
                continue;
            }
            if self.find.in_selection && !all_docs {
                if let Some((a, b)) = self.ex.range_lock {
                    let text = self.docs[i].text.clone();
                    let b = b.min(text.len());
                    if let Some((part, n)) = search::replace_all(&text[a..b], &q, &r, o) {
                        if n > 0 {
                            let t = format!("{}{}{}", &text[..a], part, &text[b..]);
                            let c = self.docs[i].cursor;
                            self.docs[i].set_text(t, Some(c));
                            total += n;
                        }
                    }
                    continue;
                }
            }
            if let Some((t, n)) = search::replace_all(&self.docs[i].text, &q, &r, o) {
                if n > 0 {
                    let c = (0, 0);
                    self.docs[i].set_text(t, Some(c));
                    total += n;
                }
            }
        }
        self.find.status = format!("Replace All: {total} occurrence(s) replaced");
    }

    pub fn count_matches(&mut self) {
        let n = self.matches_in(&self.docs[self.active].text).len();
        self.find.status = format!("Count: {n} match(es) in the current document");
    }

    pub fn find_all(&mut self, all_docs: bool) {
        let mut hits = Vec::new();
        let range: Vec<usize> = if all_docs { (0..self.docs.len()).collect() } else { vec![self.active] };
        for i in range {
            let d = &self.docs[i];
            for (s, e) in self.matches_in(&d.text) {
                let line = d.text[..s].matches('\n').count();
                let ls = d.text[..s].rfind('\n').map(|p| p + 1).unwrap_or(0);
                let le = d.text[s..].find('\n').map(|p| s + p).unwrap_or(d.text.len());
                hits.push(Hit {
                    doc_id: d.id,
                    title: d.title.clone(),
                    line,
                    text: d.text[ls..le].trim().to_owned(),
                    start: char_of_byte(&d.text, s),
                    end: char_of_byte(&d.text, e),
                    path: None,
                });
            }
        }
        self.find.results_title = format!("Search \"{}\" ({} hits)", self.find.query, hits.len());
        self.find.status = format!("Find All: {} hit(s)", hits.len());
        self.find.results = hits;
        self.find.results_open = true;
    }

    pub fn mark_all(&mut self) {
        let text = self.doc().text.clone();
        let lines: Vec<usize> = self.matches_in(&text).iter().map(|(s, _)| text[..*s].matches('\n').count()).collect();
        let n = lines.len();
        self.doc().bookmarks.extend(lines);
        self.find.status = format!("Mark: {n} match(es) bookmarked");
    }

    pub fn goto_hit(&mut self, i: usize) {
        let (id, s, e, path, line) = {
            let h = &self.find.results[i];
            (h.doc_id, h.start, h.end, h.path.clone(), h.line)
        };
        self.ex.result_idx = i;
        if let Some(p) = path {
            self.open_path(p);
            let k = self.active;
            let (a, b) = text_ops::line_range_chars(&self.docs[k], line);
            let d = &mut self.docs[k];
            d.pending_sel = Some((a, b));
            d.cursor = (a, b);
            d.scroll_to = Some(b);
            return;
        }
        if let Some(k) = self.docs.iter().position(|d| d.id == id) {
            self.active = k;
            let d = &mut self.docs[k];
            d.pending_sel = Some((s, e));
            d.cursor = (s, e);
            d.scroll_to = Some(e);
        }
    }

    pub fn goto_line_now(&mut self) {
        let Ok(n) = self.goto.input.trim().parse::<usize>() else { return };
        let by_offset = self.goto.by_offset;
        let d = self.doc();
        let target = if by_offset {
            n.min(d.char_count())
        } else {
            let line0 = n.saturating_sub(1).min(d.line_count() - 1);
            text_ops::line_range_chars(d, line0).0
        };
        d.pending_sel = Some((target, target));
        d.cursor = (target, target);
        d.scroll_to = Some(target);
        self.goto.open = false;
    }

    fn bookmark_jump(&mut self, forward: bool) {
        let d = self.doc();
        if d.bookmarks.is_empty() {
            return;
        }
        let cur = d.line_col(d.cursor.0).0 - 1;
        let target = if forward {
            d.bookmarks.range(cur + 1..).next().or(d.bookmarks.iter().next())
        } else {
            d.bookmarks.range(..cur).next_back().or(d.bookmarks.iter().next_back())
        };
        if let Some(&l) = target {
            let c = text_ops::line_range_chars(d, l).0;
            d.pending_sel = Some((c, c));
            d.cursor = (c, c);
            d.scroll_to = Some(c);
        }
    }

    fn set_clipboard(&self, ctx: &egui::Context, s: String) {
        ctx.copy_text(s);
    }

    // ---- commands --------------------------------------------------------------------

    pub fn run(&mut self, ctx: &egui::Context, cmd: Cmd) {
        self.record_macro_step(cmd);
        if matches!(cmd, Cmd::Cut | Cmd::Copy) && self.doc().has_selection() {
            let s = self.doc().selected_text();
            self.push_clip(s);
        }
        let tab = self.settings.tab_size;
        let spaces = self.settings.use_spaces;
        match cmd {
            Cmd::New => self.new_doc(),
            Cmd::Open => self.open_dialog(ctx),
            Cmd::Save => {
                let i = self.active;
                self.save_doc(i, false);
            }
            Cmd::SaveAs => {
                let i = self.active;
                self.save_doc(i, true);
            }
            Cmd::SaveAll => self.save_all(),
            Cmd::Close => {
                let id = self.doc().id;
                self.request_close(vec![id]);
            }
            Cmd::CloseAll => {
                let ids = self.docs.iter().map(|d| d.id).collect();
                self.request_close(ids);
            }
            Cmd::CloseOthers => {
                let keep = self.doc().id;
                let ids = self.docs.iter().map(|d| d.id).filter(|i| *i != keep).collect();
                self.request_close(ids);
            }
            Cmd::CloseToRight => {
                let ids = self.docs.iter().skip(self.active + 1).map(|d| d.id).collect();
                self.request_close(ids);
            }
            Cmd::Reload => self.reload(),
            Cmd::Exit => ctx.send_viewport_cmd(egui::ViewportCommand::Close),
            Cmd::Undo | Cmd::Redo => {
                let redo = cmd == Cmd::Redo;
                ctx.input_mut(|i| {
                    i.events.push(egui::Event::Key {
                        key: egui::Key::Z,
                        physical_key: Some(egui::Key::Z),
                        pressed: true,
                        repeat: false,
                        modifiers: if redo { egui::Modifiers::COMMAND | egui::Modifiers::SHIFT } else { egui::Modifiers::COMMAND },
                    })
                });
                self.focus_editor = true;
            }
            Cmd::Cut | Cmd::Copy => {
                if self.doc().has_selection() {
                    let s = self.doc().selected_text();
                    self.set_clipboard(ctx, s);
                    if cmd == Cmd::Cut && !self.doc().read_only {
                        text_ops::insert_text(self.doc(), "");
                    }
                }
            }
            Cmd::Paste => {
                #[cfg(not(target_arch = "wasm32"))]
                if let Ok(mut cb) = arboard::Clipboard::new() {
                    if let Ok(t) = cb.get_text() {
                        let t = doc::normalize(&t);
                        text_ops::insert_text(self.doc(), &t);
                    }
                }
                #[cfg(target_arch = "wasm32")]
                {
                    self.find.status = "Use Ctrl+V to paste in the browser".into();
                }
            }
            Cmd::Delete => {
                if self.doc().has_selection() {
                    text_ops::insert_text(self.doc(), "");
                } else {
                    let d = self.doc();
                    let c = d.cursor.0;
                    if c < d.char_count() {
                        d.cursor = (c, c + 1);
                        text_ops::insert_text(d, "");
                    }
                }
            }
            Cmd::SelectAll => {
                let d = self.doc();
                let n = d.char_count();
                d.pending_sel = Some((0, n));
                d.cursor = (0, n);
                self.focus_editor = true;
            }
            Cmd::DupLine => text_ops::duplicate_line(self.doc()),
            Cmd::DelLine => text_ops::delete_line(self.doc()),
            Cmd::MoveUp => text_ops::move_line(self.doc(), true),
            Cmd::MoveDown => text_ops::move_line(self.doc(), false),
            Cmd::JoinLines => text_ops::join_lines(self.doc()),
            Cmd::SplitLines => text_ops::split_lines(self.doc(), 80),
            Cmd::BlankAbove => text_ops::insert_blank_line(self.doc(), true),
            Cmd::BlankBelow => text_ops::insert_blank_line(self.doc(), false),
            Cmd::Case(m) => text_ops::convert_case(
                self.doc(),
                match m {
                    CaseMode2::Upper => CaseMode::Upper,
                    CaseMode2::Lower => CaseMode::Lower,
                    CaseMode2::Proper => CaseMode::Proper,
                    CaseMode2::ProperBlend => CaseMode::ProperBlend,
                    CaseMode2::Sentence => CaseMode::Sentence,
                    CaseMode2::SentenceBlend => CaseMode::SentenceBlend,
                    CaseMode2::Invert => CaseMode::Invert,
                    CaseMode2::Random => CaseMode::Random,
                },
            ),
            Cmd::Sort(m) => text_ops::sort_lines(self.doc(), m),
            Cmd::RemoveDup => text_ops::remove_duplicate_lines(self.doc(), false),
            Cmd::RemoveConsecDup => text_ops::remove_duplicate_lines(self.doc(), true),
            Cmd::RemoveEmpty => text_ops::remove_empty_lines(self.doc(), false),
            Cmd::RemoveBlank => text_ops::remove_empty_lines(self.doc(), true),
            Cmd::Trim(m) => text_ops::trim_lines(
                self.doc(),
                match m {
                    TrimMode2::Trailing => TrimMode::Trailing,
                    TrimMode2::Leading => TrimMode::Leading,
                    TrimMode2::Both => TrimMode::Both,
                },
            ),
            Cmd::Indent => {
                let unit = if spaces { " ".repeat(tab) } else { "\t".into() };
                text_ops::indent(self.doc(), &unit)
            }
            Cmd::Unindent => text_ops::unindent(self.doc(), tab),
            Cmd::ToggleComment => text_ops::toggle_line_comment(self.doc(), None),
            Cmd::BlockComment => text_ops::block_comment(self.doc(), true),
            Cmd::BlockUncomment => text_ops::block_comment(self.doc(), false),
            Cmd::TabsToSpaces => text_ops::tabs_to_spaces(self.doc(), tab),
            Cmd::SpacesToTabs => text_ops::leading_spaces_to_tabs(self.doc(), tab),
            Cmd::SetEol(e) => {
                let d = self.doc();
                d.eol = e;
                d.modified = true;
            }
            Cmd::SetEnc(e) => {
                let d = self.doc();
                d.encoding = e;
                d.modified = true;
            }
            Cmd::SetLang(l) => self.doc().lang = l,
            Cmd::Find | Cmd::Replace | Cmd::FindInDocs => {
                self.find.tab = match cmd {
                    Cmd::Find => FindTab::Find,
                    Cmd::Replace => FindTab::Replace,
                    _ => FindTab::InDocs,
                };
                let d = self.doc();
                if d.has_selection() {
                    let s = d.selected_text();
                    if !s.contains('\n') && s.chars().count() < 200 {
                        self.find.query = s;
                    }
                }
                self.find.open = true;
                self.find.focus = true;
            }
            Cmd::FindNext => self.find_step(true),
            Cmd::FindPrev => self.find_step(false),
            Cmd::GotoLine => {
                self.goto.open = true;
                self.goto.focus = true;
            }
            Cmd::ToggleBookmark => {
                let d = self.doc();
                let l = d.line_col(d.cursor.0).0 - 1;
                if !d.bookmarks.remove(&l) {
                    d.bookmarks.insert(l);
                }
            }
            Cmd::NextBookmark => self.bookmark_jump(true),
            Cmd::PrevBookmark => self.bookmark_jump(false),
            Cmd::ClearBookmarks => self.doc().bookmarks.clear(),
            Cmd::CopyBookmarked => {
                let d = self.doc();
                let s: Vec<&str> = d.text.split('\n').enumerate().filter(|(i, _)| d.bookmarks.contains(i)).map(|(_, l)| l).collect();
                let s = s.join("\n");
                self.set_clipboard(ctx, s);
            }
            Cmd::DeleteBookmarked => {
                let d = self.doc();
                if d.read_only {
                    return;
                }
                let t: Vec<&str> = d.text.split('\n').enumerate().filter(|(i, _)| !d.bookmarks.contains(i)).map(|(_, l)| l).collect();
                let t = t.join("\n");
                d.bookmarks.clear();
                d.set_text(t, Some((0, 0)));
            }
            Cmd::InverseBookmarks => {
                let d = self.doc();
                let n = d.line_count();
                d.bookmarks = (0..n).filter(|i| !d.bookmarks.contains(i)).collect();
            }
            Cmd::ToggleWrap => self.settings.wrap = !self.settings.wrap,
            Cmd::ToggleLineNumbers => self.settings.line_numbers = !self.settings.line_numbers,
            Cmd::ToggleWhitespace => self.settings.whitespace = !self.settings.whitespace,
            Cmd::ToggleEolMarks => self.settings.eol_marks = !self.settings.eol_marks,
            Cmd::ZoomIn => self.settings.font_size = (self.settings.font_size + 1.0).min(48.0),
            Cmd::ZoomOut => self.settings.font_size = (self.settings.font_size - 1.0).max(6.0),
            Cmd::ZoomReset => self.settings.font_size = 14.0,
            Cmd::Fullscreen => {
                self.fullscreen = !self.fullscreen;
                ctx.send_viewport_cmd(egui::ViewportCommand::Fullscreen(self.fullscreen));
            }
            Cmd::DistractionFree => self.distraction = !self.distraction,
            Cmd::ToggleDark => {
                self.settings.theme = if self.settings.dark { 1 } else { 0 };
                self.settings.dark = !self.settings.dark;
            }
            Cmd::ToggleToolbar => self.settings.show_toolbar = !self.settings.show_toolbar,
            Cmd::ToggleStatus => self.settings.show_status = !self.settings.show_status,
            Cmd::ToggleTabs => self.settings.show_tabs = !self.settings.show_tabs,
            Cmd::NextTab => self.active = (self.active + 1) % self.docs.len(),
            Cmd::PrevTab => self.active = (self.active + self.docs.len() - 1) % self.docs.len(),
            Cmd::Activate(i) => {
                if i < self.docs.len() {
                    self.active = i;
                    self.focus_editor = true;
                }
            }
            Cmd::Preferences => self.show_prefs = true,
            Cmd::About => self.show_about = true,
            Cmd::Summary => self.show_summary = true,
            Cmd::DateShort => {
                let s = chrono::Local::now().format("%H:%M %d/%m/%Y").to_string();
                text_ops::insert_text(self.doc(), &s);
            }
            Cmd::DateLong => {
                let s = chrono::Local::now().format("%A, %d %B %Y %H:%M").to_string();
                text_ops::insert_text(self.doc(), &s);
            }
            Cmd::CopyPath => {
                let d = self.doc();
                let s = d.path.as_ref().map(|p| p.to_string_lossy().into_owned()).unwrap_or_else(|| d.title.clone());
                self.set_clipboard(ctx, s);
            }
            Cmd::CopyName => {
                let s = self.doc().title.clone();
                self.set_clipboard(ctx, s);
            }
            Cmd::CopyDir => {
                let s = self.doc().path.as_ref().and_then(|p| p.parent()).map(|p| p.to_string_lossy().into_owned()).unwrap_or_default();
                self.set_clipboard(ctx, s);
            }
            Cmd::ToggleReadOnly => {
                let d = self.doc();
                d.read_only = !d.read_only;
            }
            Cmd::OpenRecent(i) => {
                if let Some(p) = self.settings.recent.get(i).cloned() {
                    self.open_path(PathBuf::from(p));
                }
            }
            Cmd::ClearRecent => self.settings.recent.clear(),
            Cmd::ShowResults => self.find.results_open = !self.find.results_open,
            other => self.run_extra(ctx, other),
        }
    }

    pub fn is_dirty_any(&self) -> bool {
        self.docs.iter().any(|d| d.modified)
    }

    pub fn session_hash(&self) -> u64 {
        hash_str(&self.docs.iter().map(|d| d.text.as_str()).collect::<String>())
    }
}

#[cfg(target_arch="wasm32")]
pub(crate) fn web_settings() -> Option<serde_json::Value> {
    let raw=web_sys::window()?.local_storage().ok()??.get_item("dataprep:appSettings").ok()??;
    serde_json::from_str(&raw).ok()
}
pub(crate) fn restore_session() -> bool {
    #[cfg(target_arch="wasm32")]
    if let Some(v)=web_settings(){return v["noteRestore"].as_bool().unwrap_or(true)}
    true
}
