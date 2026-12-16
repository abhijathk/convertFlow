//! Language list and a small, fast tokenizer used for syntax colouring.

use eframe::egui::Color32;
use serde::{Deserialize, Serialize};

#[derive(Clone, Copy, PartialEq, Eq, Debug, Serialize, Deserialize, Default)]
pub enum Lang {
    #[default]
    Plain,
    C,
    Cpp,
    CSharp,
    Css,
    Go,
    Html,
    Ini,
    Java,
    JavaScript,
    Json,
    Markdown,
    Php,
    Python,
    Ruby,
    Rust,
    Shell,
    Sql,
    Toml,
    TypeScript,
    Xml,
    Yaml,
    Batch,
    Lua,
    Perl,
    R,
    Swift,
    Kotlin,
    Dart,
    Scala,
    PowerShell,
    Diff,
    Makefile,
    Latex,
    VisualBasic,
    Haskell,
    Lisp,
    Assembly,
    Log,
}

pub const ALL_LANGS: &[Lang] = &[
    Lang::Plain,
    Lang::Batch,
    Lang::C,
    Lang::Cpp,
    Lang::CSharp,
    Lang::Css,
    Lang::Go,
    Lang::Html,
    Lang::Ini,
    Lang::Java,
    Lang::JavaScript,
    Lang::Json,
    Lang::Markdown,
    Lang::Php,
    Lang::Python,
    Lang::Ruby,
    Lang::Rust,
    Lang::Shell,
    Lang::Sql,
    Lang::Toml,
    Lang::TypeScript,
    Lang::Xml,
    Lang::Yaml,
];

impl Lang {
    pub fn name(self) -> &'static str {
        match self {
            Lang::Plain => "Normal text file",
            Lang::C => "C source file",
            Lang::Cpp => "C++ source file",
            Lang::CSharp => "C# source file",
            Lang::Css => "CSS file",
            Lang::Go => "Go source file",
            Lang::Html => "Hyper Text Markup Language file",
            Lang::Ini => "MS ini file",
            Lang::Java => "Java source file",
            Lang::JavaScript => "JavaScript file",
            Lang::Json => "JSON file",
            Lang::Markdown => "Markdown file",
            Lang::Php => "PHP Hypertext Preprocessor file",
            Lang::Python => "Python file",
            Lang::Ruby => "Ruby file",
            Lang::Rust => "Rust source file",
            Lang::Shell => "Unix script file",
            Lang::Sql => "Structured Query Language file",
            Lang::Toml => "TOML file",
            Lang::TypeScript => "TypeScript file",
            Lang::Xml => "eXtensible Markup Language file",
            Lang::Yaml => "YAML Ain't Markup Language",
            Lang::Batch => "Batch file",
            Lang::Lua => "Lua source file",
            Lang::Perl => "Perl source file",
            Lang::R => "R source file",
            Lang::Swift => "Swift source file",
            Lang::Kotlin => "Kotlin source file",
            Lang::Dart => "Dart source file",
            Lang::Scala => "Scala source file",
            Lang::PowerShell => "Windows PowerShell file",
            Lang::Diff => "Diff file",
            Lang::Makefile => "Makefile",
            Lang::Latex => "LaTeX file",
            Lang::VisualBasic => "Visual Basic file",
            Lang::Haskell => "Haskell source file",
            Lang::Lisp => "Lisp file",
            Lang::Assembly => "Assembly source file",
            Lang::Log => "Log file",
        }
    }

    pub fn menu_name(self) -> &'static str {
        match self {
            Lang::Plain => "Normal Text",
            Lang::C => "C",
            Lang::Cpp => "C++",
            Lang::CSharp => "C#",
            Lang::Css => "CSS",
            Lang::Go => "Go",
            Lang::Html => "HTML",
            Lang::Ini => "INI file",
            Lang::Java => "Java",
            Lang::JavaScript => "JavaScript",
            Lang::Json => "JSON",
            Lang::Markdown => "Markdown",
            Lang::Php => "PHP",
            Lang::Python => "Python",
            Lang::Ruby => "Ruby",
            Lang::Rust => "Rust",
            Lang::Shell => "Shell",
            Lang::Sql => "SQL",
            Lang::Toml => "TOML",
            Lang::TypeScript => "TypeScript",
            Lang::Xml => "XML",
            Lang::Yaml => "YAML",
            Lang::Batch => "Batch",
            Lang::Lua => "Lua",
            Lang::Perl => "Perl",
            Lang::R => "R",
            Lang::Swift => "Swift",
            Lang::Kotlin => "Kotlin",
            Lang::Dart => "Dart",
            Lang::Scala => "Scala",
            Lang::PowerShell => "PowerShell",
            Lang::Diff => "Diff",
            Lang::Makefile => "Makefile",
            Lang::Latex => "LaTeX",
            Lang::VisualBasic => "Visual Basic",
            Lang::Haskell => "Haskell",
            Lang::Lisp => "Lisp",
            Lang::Assembly => "Assembly",
            Lang::Log => "Log",
        }
    }

    pub fn from_ext(ext: &str) -> Lang {
        match ext.to_ascii_lowercase().as_str() {
            "c" | "h" => Lang::C,
            "cpp" | "cc" | "cxx" | "hpp" | "hh" | "hxx" => Lang::Cpp,
            "cs" => Lang::CSharp,
            "css" | "scss" => Lang::Css,
            "go" => Lang::Go,
            "html" | "htm" | "xhtml" => Lang::Html,
            "ini" | "cfg" | "conf" | "properties" => Lang::Ini,
            "java" => Lang::Java,
            "js" | "mjs" | "jsx" => Lang::JavaScript,
            "ts" | "tsx" => Lang::TypeScript,
            "json" => Lang::Json,
            "md" | "markdown" => Lang::Markdown,
            "php" => Lang::Php,
            "py" | "pyw" => Lang::Python,
            "rb" => Lang::Ruby,
            "rs" => Lang::Rust,
            "sh" | "bash" | "zsh" => Lang::Shell,
            "sql" => Lang::Sql,
            "toml" => Lang::Toml,
            "xml" | "svg" | "xsl" | "plist" => Lang::Xml,
            "yml" | "yaml" => Lang::Yaml,
            "bat" | "cmd" => Lang::Batch,
            "lua" => Lang::Lua,
            "pl" | "pm" => Lang::Perl,
            "r" => Lang::R,
            "swift" => Lang::Swift,
            "kt" | "kts" => Lang::Kotlin,
            "dart" => Lang::Dart,
            "scala" => Lang::Scala,
            "ps1" | "psm1" => Lang::PowerShell,
            "diff" | "patch" => Lang::Diff,
            "mk" | "mak" => Lang::Makefile,
            "tex" | "sty" => Lang::Latex,
            "vb" | "vbs" | "bas" => Lang::VisualBasic,
            "hs" => Lang::Haskell,
            "lisp" | "el" | "scm" | "clj" => Lang::Lisp,
            "asm" | "s" => Lang::Assembly,
            "log" => Lang::Log,
            _ => Lang::Plain,
        }
    }

    /// Line comment prefix used by "Toggle Single Line Comment".
    pub fn line_comment(self) -> Option<&'static str> {
        match self {
            Lang::C | Lang::Cpp | Lang::CSharp | Lang::Go | Lang::Java | Lang::JavaScript | Lang::TypeScript | Lang::Rust | Lang::Php => Some("//"),
            Lang::Python | Lang::Ruby | Lang::Shell | Lang::Yaml | Lang::Toml | Lang::Perl | Lang::R | Lang::PowerShell | Lang::Makefile => Some("#"),
            Lang::Swift | Lang::Kotlin | Lang::Dart | Lang::Scala => Some("//"),
            Lang::Lua | Lang::Haskell => Some("--"),
            Lang::Latex => Some("%"),
            Lang::VisualBasic => Some("'"),
            Lang::Lisp | Lang::Assembly => Some(";"),
            Lang::Sql => Some("--"),
            Lang::Ini => Some(";"),
            Lang::Batch => Some("REM "),
            _ => None,
        }
    }

    pub fn block_comment(self) -> Option<(&'static str, &'static str)> {
        match self {
            Lang::C | Lang::Cpp | Lang::CSharp | Lang::Go | Lang::Java | Lang::JavaScript | Lang::TypeScript | Lang::Rust | Lang::Php | Lang::Css | Lang::Sql | Lang::Swift | Lang::Kotlin | Lang::Dart | Lang::Scala => Some(("/*", "*/")),
            Lang::Html | Lang::Xml | Lang::Markdown => Some(("<!--", "-->")),
            _ => None,
        }
    }
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Kind {
    Normal,
    Keyword,
    Type,
    Str,
    Comment,
    Number,
    Tag,
    Attr,
    Heading,
}

#[derive(Clone, Copy, Debug)]
pub struct Span {
    pub start: usize,
    pub end: usize,
    pub kind: Kind,
}

/// Editor colour theme (the "Style Configurator" presets).
pub struct Theme {
    pub name: &'static str,
    pub dark: bool,
    pub bg: Color32,
    /// Normal, Keyword, Type, Str, Comment, Number, Tag, Attr, Heading.
    pub kinds: [Color32; 9],
}

const fn c(r: u8, g: u8, b: u8) -> Color32 {
    Color32::from_rgb(r, g, b)
}

pub const THEMES: &[Theme] = &[
    Theme { name: "convertFlow Dark", dark: true, bg: c(0x0e, 0x11, 0x16), kinds: [c(0xe6, 0xe1, 0xd7), c(0xe0, 0xa8, 0x4e), c(0x7a, 0xb0, 0xd8), c(0xc5, 0xa4, 0x6c), c(0x8a, 0x83, 0x75), c(0xb0, 0x8f, 0xe8), c(0xe0, 0xa8, 0x4e), c(0x7a, 0xb0, 0xd8), c(0xe0, 0xa8, 0x4e)] },
    Theme { name: "convertFlow Light", dark: false, bg: c(0xff, 0xff, 0xff), kinds: [c(0x1a, 0x1d, 0x21), c(0x8c, 0x54, 0x08), c(0x1c, 0x5a, 0x8a), c(0x8a, 0x5a, 0x10), c(0x6e, 0x6a, 0x60), c(0x5e, 0x37, 0xa1), c(0x8c, 0x54, 0x08), c(0x1c, 0x5a, 0x8a), c(0x8c, 0x54, 0x08)] },
    Theme { name: "Default (light)", dark: false, bg: c(0xff, 0xff, 0xff), kinds: [c(0, 0, 0), c(0, 0, 0xff), c(0x80, 0, 0xff), c(0x80, 0x80, 0x80), c(0, 0x80, 0), c(0xff, 0x80, 0), c(0, 0, 0xff), c(0xff, 0, 0), c(0x80, 0, 0)] },
    Theme { name: "Dark", dark: true, bg: c(0x1e, 0x1e, 0x1e), kinds: [c(0xdc, 0xdc, 0xdc), c(0x56, 0x9c, 0xd6), c(0x4e, 0xc9, 0xb0), c(0xce, 0x91, 0x78), c(0x6a, 0x99, 0x55), c(0xb5, 0xce, 0xa8), c(0x56, 0x9c, 0xd6), c(0x9c, 0xdc, 0xfe), c(0xdc, 0xdc, 0xaa)] },
    Theme { name: "Obsidian", dark: true, bg: c(0x29, 0x31, 0x34), kinds: [c(0xe0, 0xe2, 0xe4), c(0x93, 0xc7, 0x63), c(0x67, 0x8c, 0xb1), c(0xec, 0x76, 0x00), c(0x66, 0x74, 0x7b), c(0xff, 0xcd, 0x22), c(0x93, 0xc7, 0x63), c(0xa0, 0x82, 0xbd), c(0xf1, 0xe2, 0x94)] },
    Theme { name: "Monokai", dark: true, bg: c(0x27, 0x28, 0x22), kinds: [c(0xf8, 0xf8, 0xf2), c(0xf9, 0x26, 0x72), c(0x66, 0xd9, 0xef), c(0xe6, 0xdb, 0x74), c(0x75, 0x71, 0x5e), c(0xae, 0x81, 0xff), c(0xf9, 0x26, 0x72), c(0xa6, 0xe2, 0x2e), c(0xa6, 0xe2, 0x2e)] },
    Theme { name: "Solarized Light", dark: false, bg: c(0xfd, 0xf6, 0xe3), kinds: [c(0x58, 0x6e, 0x75), c(0x85, 0x99, 0x00), c(0xb5, 0x89, 0x00), c(0x2a, 0xa1, 0x98), c(0x93, 0xa1, 0xa1), c(0xd3, 0x36, 0x82), c(0x26, 0x8b, 0xd2), c(0xcb, 0x4b, 0x16), c(0xcb, 0x4b, 0x16)] },
    Theme { name: "Solarized Dark", dark: true, bg: c(0x00, 0x2b, 0x36), kinds: [c(0x83, 0x94, 0x96), c(0x85, 0x99, 0x00), c(0xb5, 0x89, 0x00), c(0x2a, 0xa1, 0x98), c(0x58, 0x6e, 0x75), c(0xd3, 0x36, 0x82), c(0x26, 0x8b, 0xd2), c(0xcb, 0x4b, 0x16), c(0xcb, 0x4b, 0x16)] },
    Theme { name: "Zenburn", dark: true, bg: c(0x3f, 0x3f, 0x3f), kinds: [c(0xdc, 0xdc, 0xcc), c(0xf0, 0xdf, 0xaf), c(0x93, 0xe0, 0xe3), c(0xcc, 0x93, 0x93), c(0x7f, 0x9f, 0x7f), c(0x8c, 0xd0, 0xd3), c(0xf0, 0xdf, 0xaf), c(0xdf, 0xaf, 0x8f), c(0xef, 0xef, 0xaf)] },
    Theme { name: "Black board", dark: true, bg: c(0x0c, 0x10, 0x21), kinds: [c(0xf8, 0xf8, 0xf8), c(0xfb, 0xde, 0x2d), c(0x8d, 0xa6, 0xce), c(0x61, 0xce, 0x3c), c(0xae, 0xae, 0xae), c(0xd8, 0xfa, 0x3c), c(0xfb, 0xde, 0x2d), c(0xff, 0x64, 0x00), c(0xff, 0x64, 0x00)] },
];

pub fn color(kind: Kind, theme: usize) -> Color32 {
    let t = &THEMES[theme.min(THEMES.len() - 1)];
    t.kinds[match kind {
        Kind::Normal => 0,
        Kind::Keyword => 1,
        Kind::Type => 2,
        Kind::Str => 3,
        Kind::Comment => 4,
        Kind::Number => 5,
        Kind::Tag => 6,
        Kind::Attr => 7,
        Kind::Heading => 8,
    }]
}

struct Rules {
    keywords: &'static [&'static str],
    types: &'static [&'static str],
    line: &'static [&'static str],
    block: Option<(&'static str, &'static str)>,
    quotes: &'static [u8],
    ci: bool,
}

const C_KW: &[&str] = &[
    "auto", "break", "case", "const", "continue", "default", "do", "else", "enum", "extern", "for", "goto", "if", "inline", "register", "return", "sizeof", "static", "struct", "switch", "typedef", "union", "volatile", "while", "class", "namespace", "template", "typename", "public", "private", "protected", "virtual", "new", "delete", "try", "catch", "throw", "using", "operator", "this", "nullptr", "true", "false", "override", "final", "constexpr", "noexcept", "explicit", "friend", "mutable",
];
const C_TY: &[&str] = &["int", "char", "float", "double", "void", "long", "short", "signed", "unsigned", "bool", "size_t", "uint8_t", "uint16_t", "uint32_t", "uint64_t", "int8_t", "int16_t", "int32_t", "int64_t", "string", "vector", "map", "std"];
const RUST_KW: &[&str] = &[
    "as", "async", "await", "break", "const", "continue", "crate", "dyn", "else", "enum", "extern", "false", "fn", "for", "if", "impl", "in", "let", "loop", "match", "mod", "move", "mut", "pub", "ref", "return", "self", "Self", "static", "struct", "super", "trait", "true", "type", "unsafe", "use", "where", "while",
];
const RUST_TY: &[&str] = &["i8", "i16", "i32", "i64", "i128", "isize", "u8", "u16", "u32", "u64", "u128", "usize", "f32", "f64", "bool", "char", "str", "String", "Vec", "Option", "Result", "Some", "None", "Ok", "Err", "Box", "Rc", "Arc"];
const PY_KW: &[&str] = &[
    "and", "as", "assert", "async", "await", "break", "class", "continue", "def", "del", "elif", "else", "except", "finally", "for", "from", "global", "if", "import", "in", "is", "lambda", "nonlocal", "not", "or", "pass", "raise", "return", "try", "while", "with", "yield", "True", "False", "None",
];
const PY_TY: &[&str] = &["int", "str", "float", "bool", "list", "dict", "set", "tuple", "print", "len", "range", "self", "object"];
const JS_KW: &[&str] = &[
    "async", "await", "break", "case", "catch", "class", "const", "continue", "debugger", "default", "delete", "do", "else", "export", "extends", "finally", "for", "function", "if", "import", "in", "instanceof", "let", "new", "of", "return", "super", "switch", "this", "throw", "try", "typeof", "var", "void", "while", "with", "yield", "true", "false", "null", "undefined", "interface", "type", "implements", "enum", "public", "private", "protected", "readonly", "static",
];
const JS_TY: &[&str] = &["Array", "Object", "String", "Number", "Boolean", "Promise", "Map", "Set", "console", "document", "window", "JSON", "Math", "number", "string", "boolean", "any", "void", "never"];
const JAVA_KW: &[&str] = &[
    "abstract", "assert", "break", "case", "catch", "class", "const", "continue", "default", "do", "else", "enum", "extends", "final", "finally", "for", "goto", "if", "implements", "import", "instanceof", "interface", "native", "new", "package", "private", "protected", "public", "return", "static", "strictfp", "super", "switch", "synchronized", "this", "throw", "throws", "transient", "try", "volatile", "while", "true", "false", "null", "var", "namespace", "using", "internal", "readonly", "override", "virtual", "sealed", "async", "await",
];
const JAVA_TY: &[&str] = &["int", "long", "short", "byte", "char", "float", "double", "boolean", "void", "String", "Object", "List", "Map", "string", "bool", "decimal"];
const GO_KW: &[&str] = &["break", "case", "chan", "const", "continue", "default", "defer", "else", "fallthrough", "for", "func", "go", "goto", "if", "import", "interface", "map", "package", "range", "return", "select", "struct", "switch", "type", "var", "true", "false", "nil"];
const GO_TY: &[&str] = &["int", "int8", "int16", "int32", "int64", "uint", "uint8", "uint16", "uint32", "uint64", "float32", "float64", "string", "bool", "byte", "rune", "error"];
const SH_KW: &[&str] = &["if", "then", "else", "elif", "fi", "for", "while", "do", "done", "case", "esac", "in", "function", "return", "exit", "export", "local", "echo", "cd", "set", "unset", "source", "read", "shift", "trap"];
const SQL_KW: &[&str] = &[
    "select", "from", "where", "insert", "into", "values", "update", "set", "delete", "create", "table", "drop", "alter", "add", "index", "view", "join", "inner", "left", "right", "outer", "full", "on", "group", "by", "order", "having", "limit", "offset", "union", "all", "distinct", "as", "and", "or", "not", "null", "is", "in", "like", "between", "exists", "case", "when", "then", "else", "end", "primary", "key", "foreign", "references", "default", "unique", "begin", "commit", "rollback", "asc", "desc", "true", "false",
];
const SQL_TY: &[&str] = &["int", "integer", "varchar", "char", "text", "date", "datetime", "timestamp", "boolean", "float", "double", "decimal", "bigint", "smallint", "count", "sum", "avg", "min", "max"];
const RUBY_KW: &[&str] = &["alias", "and", "begin", "break", "case", "class", "def", "defined?", "do", "else", "elsif", "end", "ensure", "false", "for", "if", "in", "module", "next", "nil", "not", "or", "redo", "rescue", "retry", "return", "self", "super", "then", "true", "undef", "unless", "until", "when", "while", "yield", "require", "puts"];
const PHP_KW: &[&str] = &["abstract", "and", "array", "as", "break", "case", "catch", "class", "clone", "const", "continue", "declare", "default", "do", "echo", "else", "elseif", "extends", "final", "finally", "for", "foreach", "function", "global", "if", "implements", "include", "interface", "namespace", "new", "or", "private", "protected", "public", "require", "return", "static", "switch", "throw", "trait", "try", "use", "var", "while", "true", "false", "null"];
const CSS_KW: &[&str] = &["important", "inherit", "initial", "none", "auto", "solid", "block", "inline", "flex", "grid", "absolute", "relative", "fixed", "bold", "normal", "italic", "transparent"];
const JSON_KW: &[&str] = &["true", "false", "null"];
const TOML_KW: &[&str] = &["true", "false"];
const YAML_KW: &[&str] = &["true", "false", "null", "yes", "no", "on", "off"];
const BAT_KW: &[&str] = &["echo", "set", "if", "else", "goto", "call", "exit", "for", "in", "do", "not", "exist", "pause", "rem", "cd", "dir", "copy", "del", "start", "setlocal", "endlocal", "off", "on"];

const LUA_KW: &[&str] = &["and", "break", "do", "else", "elseif", "end", "false", "for", "function", "goto", "if", "in", "local", "nil", "not", "or", "repeat", "return", "then", "true", "until", "while"];
const PERL_KW: &[&str] = &["my", "our", "local", "sub", "if", "elsif", "else", "unless", "while", "until", "for", "foreach", "return", "use", "no", "package", "require", "last", "next", "redo", "print", "die", "eq", "ne", "lt", "gt", "and", "or", "not"];
const R_KW: &[&str] = &["if", "else", "repeat", "while", "function", "for", "in", "next", "break", "TRUE", "FALSE", "NULL", "NA", "Inf", "NaN", "library", "return"];
const SWIFT_KW: &[&str] = &["let", "var", "func", "class", "struct", "enum", "protocol", "extension", "if", "else", "guard", "switch", "case", "default", "for", "while", "repeat", "return", "import", "in", "is", "as", "try", "catch", "throw", "throws", "init", "self", "super", "nil", "true", "false", "public", "private", "internal", "static", "override", "where"];
const KOTLIN_KW: &[&str] = &["fun", "val", "var", "class", "object", "interface", "if", "else", "when", "for", "while", "do", "return", "import", "package", "in", "is", "as", "try", "catch", "throw", "this", "super", "null", "true", "false", "override", "open", "data", "sealed", "companion", "private", "public", "internal", "suspend"];
const PS_KW: &[&str] = &["function", "param", "if", "elseif", "else", "switch", "foreach", "for", "while", "do", "until", "return", "break", "continue", "try", "catch", "finally", "throw", "begin", "process", "end", "filter", "in", "$true", "$false", "$null"];
const HS_KW: &[&str] = &["module", "import", "where", "let", "in", "if", "then", "else", "case", "of", "do", "data", "type", "newtype", "class", "instance", "deriving", "infixl", "infixr", "True", "False"];
const LISP_KW: &[&str] = &["defun", "defmacro", "define", "lambda", "let", "let*", "if", "cond", "when", "unless", "setq", "setf", "progn", "loop", "quote", "nil", "t", "def", "fn", "ns"];
const VB_KW: &[&str] = &["Dim", "As", "If", "Then", "Else", "ElseIf", "End", "For", "Next", "While", "Wend", "Do", "Loop", "Sub", "Function", "Return", "Class", "Public", "Private", "Imports", "Module", "New", "Not", "And", "Or", "True", "False", "Nothing", "Select", "Case", "Try", "Catch", "Finally", "Throw"];
const ASM_KW: &[&str] = &["mov", "push", "pop", "add", "sub", "mul", "div", "jmp", "je", "jne", "jz", "jnz", "call", "ret", "cmp", "lea", "int", "nop", "and", "or", "xor", "not", "shl", "shr", "inc", "dec", "section", "global", "extern", "db", "dw", "dd"];
const TEX_KW: &[&str] = &["begin", "end", "documentclass", "usepackage", "section", "subsection", "chapter", "label", "ref", "cite", "textbf", "textit", "item", "newcommand", "title", "author", "maketitle"];
const MAKE_KW: &[&str] = &["ifeq", "ifneq", "ifdef", "ifndef", "else", "endif", "include", "define", "endef", "export", "override", ".PHONY", "all", "clean"];
const LOG_KW: &[&str] = &["ERROR", "FATAL", "WARN", "WARNING", "INFO", "DEBUG", "TRACE", "Exception", "error", "warning"];

fn rules(lang: Lang) -> Rules {
    let cstyle_block = Some(("/*", "*/"));
    match lang {
        Lang::C | Lang::Cpp => Rules { keywords: C_KW, types: C_TY, line: &["//", "#"], block: cstyle_block, quotes: b"\"'", ci: false },
        Lang::CSharp | Lang::Java => Rules { keywords: JAVA_KW, types: JAVA_TY, line: &["//"], block: cstyle_block, quotes: b"\"'", ci: false },
        Lang::Rust => Rules { keywords: RUST_KW, types: RUST_TY, line: &["//"], block: cstyle_block, quotes: b"\"", ci: false },
        Lang::Go => Rules { keywords: GO_KW, types: GO_TY, line: &["//"], block: cstyle_block, quotes: b"\"'`", ci: false },
        Lang::JavaScript | Lang::TypeScript => Rules { keywords: JS_KW, types: JS_TY, line: &["//"], block: cstyle_block, quotes: b"\"'`", ci: false },
        Lang::Php => Rules { keywords: PHP_KW, types: &[], line: &["//", "#"], block: cstyle_block, quotes: b"\"'", ci: false },
        Lang::Python => Rules { keywords: PY_KW, types: PY_TY, line: &["#"], block: None, quotes: b"\"'", ci: false },
        Lang::Ruby => Rules { keywords: RUBY_KW, types: &[], line: &["#"], block: None, quotes: b"\"'", ci: false },
        Lang::Shell => Rules { keywords: SH_KW, types: &[], line: &["#"], block: None, quotes: b"\"'", ci: false },
        Lang::Sql => Rules { keywords: SQL_KW, types: SQL_TY, line: &["--"], block: cstyle_block, quotes: b"\"'", ci: true },
        Lang::Css => Rules { keywords: CSS_KW, types: &[], line: &[], block: cstyle_block, quotes: b"\"'", ci: false },
        Lang::Json => Rules { keywords: JSON_KW, types: &[], line: &[], block: None, quotes: b"\"", ci: false },
        Lang::Toml => Rules { keywords: TOML_KW, types: &[], line: &["#"], block: None, quotes: b"\"'", ci: false },
        Lang::Yaml => Rules { keywords: YAML_KW, types: &[], line: &["#"], block: None, quotes: b"\"'", ci: false },
        Lang::Ini => Rules { keywords: &[], types: &[], line: &[";", "#"], block: None, quotes: b"\"", ci: false },
        Lang::Batch => Rules { keywords: BAT_KW, types: &[], line: &["REM ", "rem ", "::"], block: None, quotes: b"\"", ci: true },
        Lang::Lua => Rules { keywords: LUA_KW, types: &[], line: &["--"], block: None, quotes: b"\"'", ci: false },
        Lang::Perl => Rules { keywords: PERL_KW, types: &[], line: &["#"], block: None, quotes: b"\"'", ci: false },
        Lang::R => Rules { keywords: R_KW, types: &[], line: &["#"], block: None, quotes: b"\"'", ci: false },
        Lang::Swift | Lang::Scala | Lang::Dart => Rules { keywords: SWIFT_KW, types: JAVA_TY, line: &["//"], block: cstyle_block, quotes: b"\"'", ci: false },
        Lang::Kotlin => Rules { keywords: KOTLIN_KW, types: JAVA_TY, line: &["//"], block: cstyle_block, quotes: b"\"'", ci: false },
        Lang::PowerShell => Rules { keywords: PS_KW, types: &[], line: &["#"], block: None, quotes: b"\"'", ci: true },
        Lang::Haskell => Rules { keywords: HS_KW, types: &[], line: &["--"], block: None, quotes: b"\"", ci: false },
        Lang::Lisp => Rules { keywords: LISP_KW, types: &[], line: &[";"], block: None, quotes: b"\"", ci: false },
        Lang::VisualBasic => Rules { keywords: VB_KW, types: &[], line: &["'"], block: None, quotes: b"\"", ci: true },
        Lang::Assembly => Rules { keywords: ASM_KW, types: &[], line: &[";"], block: None, quotes: b"\"'", ci: true },
        Lang::Latex => Rules { keywords: TEX_KW, types: &[], line: &["%"], block: None, quotes: b"", ci: false },
        Lang::Makefile => Rules { keywords: MAKE_KW, types: &[], line: &["#"], block: None, quotes: b"\"'", ci: false },
        Lang::Log => Rules { keywords: LOG_KW, types: &[], line: &[], block: None, quotes: b"\"", ci: false },
        _ => Rules { keywords: &[], types: &[], line: &[], block: None, quotes: b"", ci: false },
    }
}

fn is_ident_start(b: u8) -> bool {
    b.is_ascii_alphabetic() || b == b'_' || b == b'$' || b == b'@'
}
fn is_ident(b: u8) -> bool {
    b.is_ascii_alphanumeric() || b == b'_'
}

fn next_boundary(text: &str, mut i: usize) -> usize {
    i += 1;
    while i < text.len() && !text.is_char_boundary(i) {
        i += 1;
    }
    i
}

pub fn tokenize(text: &str, lang: Lang) -> Vec<Span> {
    match lang {
        Lang::Plain => Vec::new(),
        Lang::Html | Lang::Xml => tokenize_markup(text),
        Lang::Markdown => tokenize_markdown(text),
        Lang::Diff => tokenize_diff(text),
        _ => tokenize_code(text, lang),
    }
}

fn tokenize_code(text: &str, lang: Lang) -> Vec<Span> {
    let r = rules(lang);
    let b = text.as_bytes();
    let n = b.len();
    let mut out = Vec::new();
    let mut i = 0;
    let section_lines = matches!(lang, Lang::Ini | Lang::Toml);
    'outer: while i < n {
        if section_lines && b[i] == b'[' && (i == 0 || b[i - 1] == b'\n') {
            let end = text[i..].find('\n').map(|p| i + p).unwrap_or(n);
            out.push(Span { start: i, end, kind: Kind::Heading });
            i = end;
            continue;
        }
        for lc in r.line {
            if b[i..].starts_with(lc.as_bytes()) {
                let end = text[i..].find('\n').map(|p| i + p).unwrap_or(n);
                out.push(Span { start: i, end, kind: Kind::Comment });
                i = end;
                continue 'outer;
            }
        }
        if let Some((open, close)) = r.block {
            if b[i..].starts_with(open.as_bytes()) {
                let end = text[i + open.len()..].find(close).map(|p| i + open.len() + p + close.len()).unwrap_or(n);
                out.push(Span { start: i, end, kind: Kind::Comment });
                i = end;
                continue;
            }
        }
        let c = b[i];
        if r.quotes.contains(&c) {
            let multiline = c == b'`';
            let mut j = i + 1;
            while j < n {
                if b[j] == b'\\' {
                    j += 2;
                    continue;
                }
                if b[j] == c {
                    j += 1;
                    break;
                }
                if b[j] == b'\n' && !multiline {
                    break;
                }
                j += 1;
            }
            let j = j.min(n);
            let j = if text.is_char_boundary(j) { j } else { next_boundary(text, j) };
            out.push(Span { start: i, end: j, kind: Kind::Str });
            i = j;
            continue;
        }
        if c.is_ascii_digit() {
            let mut j = i + 1;
            while j < n && (b[j].is_ascii_alphanumeric() || b[j] == b'.' || b[j] == b'_') {
                j += 1;
            }
            out.push(Span { start: i, end: j, kind: Kind::Number });
            i = j;
            continue;
        }
        if is_ident_start(c) {
            let mut j = i + 1;
            while j < n && is_ident(b[j]) {
                j += 1;
            }
            let word = &text[i..j];
            let hit = |list: &[&str]| {
                if r.ci {
                    list.iter().any(|k| k.eq_ignore_ascii_case(word))
                } else {
                    list.contains(&word)
                }
            };
            let kind = if hit(r.keywords) {
                Some(Kind::Keyword)
            } else if hit(r.types) {
                Some(Kind::Type)
            } else {
                None
            };
            if let Some(kind) = kind {
                out.push(Span { start: i, end: j, kind });
            }
            i = j;
            continue;
        }
        i = next_boundary(text, i);
    }
    out
}

fn tokenize_markup(text: &str) -> Vec<Span> {
    let b = text.as_bytes();
    let n = b.len();
    let mut out = Vec::new();
    let mut i = 0;
    while i < n {
        if b[i..].starts_with(b"<!--") {
            let end = text[i + 4..].find("-->").map(|p| i + 4 + p + 3).unwrap_or(n);
            out.push(Span { start: i, end, kind: Kind::Comment });
            i = end;
            continue;
        }
        if b[i] == b'<' && i + 1 < n && (b[i + 1].is_ascii_alphabetic() || matches!(b[i + 1], b'/' | b'!' | b'?')) {
            let mut j = i + 1;
            while j < n && (b[j].is_ascii_alphanumeric() || matches!(b[j], b'/' | b'!' | b'?' | b':' | b'-' | b'_' | b'.')) {
                j += 1;
            }
            out.push(Span { start: i, end: j, kind: Kind::Tag });
            while j < n && b[j] != b'>' {
                if b[j] == b'"' || b[j] == b'\'' {
                    let q = b[j];
                    let mut k = j + 1;
                    while k < n && b[k] != q {
                        k += 1;
                    }
                    let k = (k + 1).min(n);
                    out.push(Span { start: j, end: k, kind: Kind::Str });
                    j = k;
                } else if is_ident_start(b[j]) {
                    let mut k = j + 1;
                    while k < n && (b[k].is_ascii_alphanumeric() || matches!(b[k], b'-' | b'_' | b':')) {
                        k += 1;
                    }
                    out.push(Span { start: j, end: k, kind: Kind::Attr });
                    j = k;
                } else {
                    j = next_boundary(text, j);
                }
            }
            if j < n {
                let start = if j > 0 && b[j - 1] == b'/' { j - 1 } else { j };
                out.push(Span { start, end: j + 1, kind: Kind::Tag });
                j += 1;
            }
            i = j;
            continue;
        }
        i = next_boundary(text, i);
    }
    out
}

fn tokenize_markdown(text: &str) -> Vec<Span> {
    let mut out = Vec::new();
    let mut pos = 0;
    let mut fenced = false;
    for line in text.split_inclusive('\n') {
        let end = pos + line.trim_end_matches('\n').len();
        let t = line.trim_start();
        if t.starts_with("```") {
            fenced = !fenced;
            out.push(Span { start: pos, end, kind: Kind::Comment });
        } else if fenced {
            out.push(Span { start: pos, end, kind: Kind::Str });
        } else if t.starts_with('#') {
            out.push(Span { start: pos, end, kind: Kind::Heading });
        } else if t.starts_with('>') {
            out.push(Span { start: pos, end, kind: Kind::Comment });
        } else if t.starts_with("- ") || t.starts_with("* ") || t.starts_with("+ ") {
            let off = line.len() - t.len();
            out.push(Span { start: pos + off, end: pos + off + 1, kind: Kind::Keyword });
        }
        pos += line.len();
    }
    out
}

fn tokenize_diff(text: &str) -> Vec<Span> {
    let mut out = Vec::new();
    let mut pos = 0;
    for line in text.split_inclusive('\n') {
        let end = pos + line.trim_end_matches('\n').len();
        let kind = if line.starts_with("+++") || line.starts_with("---") || line.starts_with("diff ") || line.starts_with("index ") {
            Some(Kind::Heading)
        } else if line.starts_with("@@") {
            Some(Kind::Tag)
        } else if line.starts_with('+') {
            Some(Kind::Str)
        } else if line.starts_with('-') {
            Some(Kind::Keyword)
        } else {
            None
        };
        if let Some(kind) = kind {
            out.push(Span { start: pos, end, kind });
        }
        pos += line.len();
    }
    out
}

/// Keywords and built-in type names of a language (for word completion).
pub fn keywords(lang: Lang) -> Vec<&'static str> {
    let r = rules(lang);
    r.keywords.iter().chain(r.types.iter()).copied().collect()
}
