//! One open document: its text, file identity, encoding, line endings and editor state.

use crate::syntax::{Lang, Span};
use serde::{Deserialize, Serialize};
use std::collections::BTreeSet;
use std::hash::{Hash, Hasher};
use std::path::PathBuf;

#[derive(Clone, Copy, PartialEq, Eq, Debug, Serialize, Deserialize)]
pub enum Eol {
    Crlf,
    Lf,
    Cr,
}

impl Eol {
    pub fn label(self) -> &'static str {
        match self {
            Eol::Crlf => "Windows (CR LF)",
            Eol::Lf => "Unix (LF)",
            Eol::Cr => "Macintosh (CR)",
        }
    }
    pub fn short(self) -> &'static str {
        match self {
            Eol::Crlf => "CRLF",
            Eol::Lf => "LF",
            Eol::Cr => "CR",
        }
    }
    pub fn seq(self) -> &'static str {
        match self {
            Eol::Crlf => "\r\n",
            Eol::Lf => "\n",
            Eol::Cr => "\r",
        }
    }
    pub fn native() -> Eol {
        if cfg!(windows) {
            Eol::Crlf
        } else {
            Eol::Lf
        }
    }
}

#[derive(Clone, Copy, PartialEq, Eq, Debug, Serialize, Deserialize)]
pub enum Encoding {
    Utf8,
    Utf8Bom,
    Utf16Le,
    Utf16Be,
    Ansi,
    /// Index into [`CHARSETS`].
    Legacy(u8),
}

pub const ALL_ENCODINGS: &[Encoding] = &[Encoding::Ansi, Encoding::Utf8, Encoding::Utf8Bom, Encoding::Utf16Be, Encoding::Utf16Le];

/// (menu group, label, codec) for the "Character sets" menu.
pub const CHARSETS: &[(&str, &str, &encoding_rs::Encoding)] = &[
    ("Arabic", "ISO 8859-6", encoding_rs::ISO_8859_6),
    ("Arabic", "Windows-1256", encoding_rs::WINDOWS_1256),
    ("Baltic", "Windows-1257", encoding_rs::WINDOWS_1257),
    ("Baltic", "ISO 8859-4", encoding_rs::ISO_8859_4),
    ("Celtic", "ISO 8859-14", encoding_rs::ISO_8859_14),
    ("Cyrillic", "ISO 8859-5", encoding_rs::ISO_8859_5),
    ("Cyrillic", "KOI8-R", encoding_rs::KOI8_R),
    ("Cyrillic", "KOI8-U", encoding_rs::KOI8_U),
    ("Cyrillic", "Windows-1251", encoding_rs::WINDOWS_1251),
    ("Central European", "ISO 8859-2", encoding_rs::ISO_8859_2),
    ("Central European", "Windows-1250", encoding_rs::WINDOWS_1250),
    ("Chinese", "Big5 (Traditional)", encoding_rs::BIG5),
    ("Chinese", "GB18030 (Simplified)", encoding_rs::GB18030),
    ("Chinese", "GBK (Simplified)", encoding_rs::GBK),
    ("Greek", "ISO 8859-7", encoding_rs::ISO_8859_7),
    ("Greek", "Windows-1253", encoding_rs::WINDOWS_1253),
    ("Hebrew", "ISO 8859-8", encoding_rs::ISO_8859_8),
    ("Hebrew", "Windows-1255", encoding_rs::WINDOWS_1255),
    ("Japanese", "Shift JIS", encoding_rs::SHIFT_JIS),
    ("Japanese", "EUC-JP", encoding_rs::EUC_JP),
    ("Korean", "EUC-KR", encoding_rs::EUC_KR),
    ("North European", "ISO 8859-10", encoding_rs::ISO_8859_10),
    ("Thai", "Windows-874", encoding_rs::WINDOWS_874),
    ("Turkish", "Windows-1254", encoding_rs::WINDOWS_1254),
    ("Western European", "ISO 8859-1", encoding_rs::WINDOWS_1252),
    ("Western European", "ISO 8859-15", encoding_rs::ISO_8859_15),
    ("Vietnamese", "Windows-1258", encoding_rs::WINDOWS_1258),
];

impl Encoding {
    pub fn label(self) -> String {
        match self {
            Encoding::Utf8 => "UTF-8".into(),
            Encoding::Utf8Bom => "UTF-8-BOM".into(),
            Encoding::Utf16Le => "UTF-16 LE BOM".into(),
            Encoding::Utf16Be => "UTF-16 BE BOM".into(),
            Encoding::Ansi => "ANSI".into(),
            Encoding::Legacy(i) => CHARSETS.get(i as usize).map(|c| c.1.to_owned()).unwrap_or_else(|| "ANSI".into()),
        }
    }
}

pub fn decode(bytes: &[u8]) -> (String, Encoding) {
    if bytes.starts_with(&[0xEF, 0xBB, 0xBF]) {
        return (String::from_utf8_lossy(&bytes[3..]).into_owned(), Encoding::Utf8Bom);
    }
    if bytes.starts_with(&[0xFF, 0xFE]) || bytes.starts_with(&[0xFE, 0xFF]) {
        let le = bytes[0] == 0xFF;
        let units: Vec<u16> = bytes[2..]
            .chunks_exact(2)
            .map(|c| if le { u16::from_le_bytes([c[0], c[1]]) } else { u16::from_be_bytes([c[0], c[1]]) })
            .collect();
        return (String::from_utf16_lossy(&units), if le { Encoding::Utf16Le } else { Encoding::Utf16Be });
    }
    match std::str::from_utf8(bytes) {
        Ok(s) => (s.to_owned(), Encoding::Utf8),
        Err(_) => (encoding_rs::WINDOWS_1252.decode_without_bom_handling(bytes).0.into_owned(), Encoding::Ansi),
    }
}

/// Read `bytes` as if they were stored in `enc` (used by Encoding > character set).
pub fn decode_as(bytes: &[u8], enc: Encoding) -> String {
    match enc {
        Encoding::Utf8 => String::from_utf8_lossy(bytes).into_owned(),
        Encoding::Utf8Bom | Encoding::Utf16Le | Encoding::Utf16Be => decode(bytes).0,
        Encoding::Ansi => encoding_rs::WINDOWS_1252.decode_without_bom_handling(bytes).0.into_owned(),
        Encoding::Legacy(i) => CHARSETS.get(i as usize).map(|c| c.2.decode_without_bom_handling(bytes).0.into_owned()).unwrap_or_default(),
    }
}

pub fn encode(text: &str, enc: Encoding) -> Vec<u8> {
    match enc {
        Encoding::Utf8 => text.as_bytes().to_vec(),
        Encoding::Utf8Bom => {
            let mut v = vec![0xEF, 0xBB, 0xBF];
            v.extend_from_slice(text.as_bytes());
            v
        }
        Encoding::Utf16Le => {
            let mut v = vec![0xFF, 0xFE];
            for u in text.encode_utf16() {
                v.extend_from_slice(&u.to_le_bytes());
            }
            v
        }
        Encoding::Utf16Be => {
            let mut v = vec![0xFE, 0xFF];
            for u in text.encode_utf16() {
                v.extend_from_slice(&u.to_be_bytes());
            }
            v
        }
        Encoding::Ansi => encoding_rs::WINDOWS_1252.encode(text).0.into_owned(),
        Encoding::Legacy(i) => CHARSETS.get(i as usize).map(|c| c.2.encode(text).0.into_owned()).unwrap_or_default(),
    }
}

pub fn detect_eol(s: &str) -> Eol {
    match s.find(['\r', '\n']) {
        Some(i) => {
            let b = s.as_bytes();
            if b[i] == b'\n' {
                Eol::Lf
            } else if b.get(i + 1) == Some(&b'\n') {
                Eol::Crlf
            } else {
                Eol::Cr
            }
        }
        None => Eol::native(),
    }
}

/// Internal text always uses `\n`.
pub fn normalize(s: &str) -> String {
    if !s.contains('\r') {
        return s.to_owned();
    }
    s.replace("\r\n", "\n").replace('\r', "\n")
}

pub fn apply_eol(s: &str, eol: Eol) -> String {
    match eol {
        Eol::Lf => s.to_owned(),
        _ => s.replace('\n', eol.seq()),
    }
}

pub fn hash_str(s: &str) -> u64 {
    let mut h = std::collections::hash_map::DefaultHasher::new();
    s.hash(&mut h);
    h.finish()
}

#[derive(Serialize, Deserialize)]
pub struct Doc {
    pub id: u64,
    pub title: String,
    pub path: Option<PathBuf>,
    pub text: String,
    pub modified: bool,
    pub eol: Eol,
    pub encoding: Encoding,
    pub lang: Lang,
    pub bookmarks: BTreeSet<usize>,
    pub read_only: bool,
    #[serde(default)]
    pub pinned: bool,
    /// Tab colour 1..=5, 0 = none.
    #[serde(default)]
    pub color: u8,
    /// Marked tokens: (style 1..=5, query, whole word, match case, regex).
    #[serde(default)]
    pub marks: Vec<(u8, String, bool, bool, bool)>,
    /// Lines that were changed and then saved (green change-history margin).
    #[serde(default)]
    pub saved_changes: BTreeSet<usize>,
    /// Re-read the file when it changes on disk (tail -f).
    #[serde(default)]
    pub monitor: bool,

    /// Text as last loaded or saved, for the change-history margin.
    #[serde(skip)]
    pub base_text: Option<String>,
    #[serde(skip)]
    pub last_lines: usize,
    #[serde(skip)]
    pub disk_stamp: Option<std::time::SystemTime>,
    #[serde(skip)]
    pub change_cache: Option<(u64, Vec<usize>)>,
    #[serde(skip)]
    pub anchor: Option<usize>,
    #[serde(skip)]
    pub complete: Option<(String, usize, usize)>,
    /// Cursor as (primary, secondary) character indices, refreshed every frame.
    #[serde(skip)]
    pub cursor: (usize, usize),
    /// Selection to apply on the next frame (character indices).
    #[serde(skip)]
    pub pending_sel: Option<(usize, usize)>,
    #[serde(skip)]
    pub scroll_to: Option<usize>,
    #[serde(skip)]
    pub hl_cache: Option<(u64, Lang, Vec<Span>)>,
    #[serde(skip)]
    pub match_cache: Option<(u64, Vec<(usize, usize, eframe::egui::Color32)>)>,
}

impl Doc {
    pub fn new(id: u64, title: String) -> Doc {
        Doc {
            id,
            title,
            path: None,
            text: String::new(),
            modified: false,
            eol: Eol::native(),
            encoding: Encoding::Utf8,
            lang: Lang::Plain,
            bookmarks: BTreeSet::new(),
            read_only: false,
            pinned: false,
            color: 0,
            marks: Vec::new(),
            saved_changes: BTreeSet::new(),
            monitor: false,
            base_text: None,
            last_lines: 1,
            disk_stamp: None,
            change_cache: None,
            anchor: None,
            complete: None,
            cursor: (0, 0),
            pending_sel: None,
            scroll_to: None,
            hl_cache: None,
            match_cache: None,
        }
    }

    pub fn from_bytes(id: u64, title: String, path: Option<PathBuf>, bytes: &[u8]) -> Doc {
        let (raw, encoding) = decode(bytes);
        let mut d = Doc::new(id, title);
        d.eol = detect_eol(&raw);
        d.text = normalize(&raw);
        d.encoding = encoding;
        let ext = d.title.rsplit('.').next().filter(|e| *e != d.title).unwrap_or("");
        d.lang = Lang::from_ext(ext);
        d.path = path;
        d.base_text = Some(d.text.clone());
        d
    }

    pub fn to_bytes(&self) -> Vec<u8> {
        encode(&apply_eol(&self.text, self.eol), self.encoding)
    }

    pub fn sel(&self) -> (usize, usize) {
        (self.cursor.0.min(self.cursor.1), self.cursor.0.max(self.cursor.1))
    }

    pub fn has_selection(&self) -> bool {
        self.cursor.0 != self.cursor.1
    }

    pub fn selected_text(&self) -> String {
        let (a, b) = self.sel();
        self.text.chars().skip(a).take(b - a).collect()
    }

    pub fn char_count(&self) -> usize {
        self.text.chars().count()
    }

    pub fn line_count(&self) -> usize {
        self.text.matches('\n').count() + 1
    }

    /// (line, column) of a character index, both 1-based.
    pub fn line_col(&self, idx: usize) -> (usize, usize) {
        let mut line = 1;
        let mut col = 1;
        for (i, c) in self.text.chars().enumerate() {
            if i >= idx {
                break;
            }
            if c == '\n' {
                line += 1;
                col = 1;
            } else {
                col += 1;
            }
        }
        (line, col)
    }

    pub fn set_text(&mut self, text: String, sel: Option<(usize, usize)>) {
        self.text = text;
        self.modified = true;
        if let Some(s) = sel {
            self.pending_sel = Some(s);
            self.cursor = s;
        }
    }
}

pub fn byte_of_char(s: &str, c: usize) -> usize {
    s.char_indices().nth(c).map(|(i, _)| i).unwrap_or(s.len())
}

pub fn char_of_byte(s: &str, b: usize) -> usize {
    s[..b.min(s.len())].chars().count()
}
