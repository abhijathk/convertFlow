//! Drawing: menus, toolbar, tabs, editor, status bar and dialogs.

use crate::app::*;
use crate::doc::{hash_str, Encoding, ALL_ENCODINGS};
use crate::syntax::{self, Kind, Lang, Span, ALL_LANGS};
use crate::text_ops::{self, SortMode};
use eframe::egui::{
    self, text::CCursor, text::CCursorRange, text::LayoutJob, text::TextFormat, Align, Button, Color32, FontId, Id, Key, Margin, Modifiers, Pos2, Rect, RichText, ScrollArea, Sense, Stroke, TextBuffer, TextEdit, Ui,
};

fn sc(s: &str) -> String {
    if cfg!(target_os = "macos") {
        s.replace("Ctrl+", "Cmd+")
    } else {
        s.to_owned()
    }
}

/// A menu row. Its keyboard shortcut is not printed beside it; it appears as a tip only while the row is hovered.
fn item(ui: &mut Ui, cmds: &mut Vec<Cmd>, label: &str, shortcut: &str, cmd: Cmd) {
    let mut resp = ui.add(Button::new(label));
    if !shortcut.is_empty() {
        resp = resp.on_hover_text(sc(shortcut));
    }
    if resp.clicked() {
        cmds.push(cmd);
        ui.close();
    }
}

fn check(ui: &mut Ui, cmds: &mut Vec<Cmd>, label: &str, shortcut: &str, on: bool, cmd: Cmd) {
    let mark = if on { "\u{2714}  " } else { "      " };
    item(ui, cmds, &format!("{mark}{label}"), shortcut, cmd);
}

/// Use the Tools typeface for both the interface and document.
pub fn install_fonts(ctx: &egui::Context) {
    use egui::FontFamily::{Monospace, Proportional, Name};
    let mut fonts = egui::FontDefinitions::default();
    for (name, bytes) in [
        ("strong", include_bytes!("../assets/IBMPlexMono-SemiBold.ttf").as_slice()),
        ("plex", include_bytes!("../assets/IBMPlexMono-Regular.ttf").as_slice()),
    ] {
        fonts.font_data.insert(name.into(), std::sync::Arc::new(egui::FontData::from_static(bytes)));
    }
    for weight in ["medium", "strong"] {
        let mut family = fonts.families[&Proportional].clone();
        family.insert(0, if weight == "medium" { "plex" } else { "strong" }.into());
        fonts.families.insert(Name(weight.into()), family);
    }
    fonts.families.entry(Proportional).or_default().insert(0, "plex".into());
    fonts.families.entry(Monospace).or_default().insert(0, "plex".into());
    ctx.set_fonts(fonts);
}

/// Tools palette from src/styles/globals.css.
pub struct Pal {
    pub bg: Color32,
    pub surface: Color32,
    pub panel: Color32,
    pub border: Color32,
    pub ink: Color32,
    pub dim: Color32,
    pub muted: Color32,
    pub accent: Color32,
    pub accent_ink: Color32,
    pub hover: Color32,
    /// A selected row or tab: the accent at low strength.
    pub sel: Color32,
    pub err: Color32,
    pub ok: Color32,
    pub warn: Color32,
}

#[cfg(target_arch = "wasm32")]
thread_local! {
    static ACCENT: std::cell::Cell<usize> = const { std::cell::Cell::new(0) };
}

#[cfg(target_arch = "wasm32")]
pub fn set_accent(name: &str) {
    ACCENT.set(match name {
        "aqua" => 1,
        "blue" => 2,
        "blush" => 3,
        "butter" => 4,
        "clay" => 5,
        "green" => 6,
        "lavender" => 7,
        "lichen" => 8,
        "mint" => 9,
        "peach" => 10,
        "sage" => 11,
        "sand" => 12,
        "sky" => 13,
        "taupe" => 14,
        "violet" => 15,
        _ => 0,
    });
}

pub fn pal(dark: bool) -> Pal {
    let base = base_palette(dark);
    #[cfg(target_arch = "wasm32")]
    {
        let mut p = base;
        // Dark and light pairs follow src/styles/palette.css.
        let colors: [(u32, u32); 16] = [
            (0xe0a84e, 0x8c5408), // amber
            (0x82edf0, 0x007b80), // aqua
            (0x87baff, 0x1855ac), // blue
            (0xffb7ca, 0xa23c60), // blush
            (0xffe59c, 0x806000), // butter
            (0xe9ac97, 0x984c35), // clay
            (0x69d5aa, 0x056348), // green
            (0xd9c6ff, 0x7751a0), // lavender
            (0xcbd49f, 0x596528), // lichen
            (0xa9efd0, 0x247456), // mint
            (0xffc6a2, 0x994e25), // peach
            (0xb2cdb4, 0x43664c), // sage
            (0xe8d2ae, 0x795a31), // sand
            (0xaedfff, 0x266b97), // sky
            (0xccb9b1, 0x705549), // taupe
            (0xc1a4ff, 0x6632b4), // violet
        ];
        let pair = colors[ACCENT.get()];
        let rgb = if dark { pair.0 } else { pair.1 };
        p.accent = Color32::from_rgb((rgb >> 16) as u8, (rgb >> 8) as u8, rgb as u8);
        let tint = |gray: u8, percent: u32| {
            let mix = |channel: u8| ((gray as u32 * (100 - percent) + channel as u32 * percent + 50) / 100) as u8;
            Color32::from_rgb(mix(p.accent.r()), mix(p.accent.g()), mix(p.accent.b()))
        };
        p.bg = if dark { tint(12, 4) } else { tint(255, 2) };
        p.surface = if dark { tint(22, 4) } else { Color32::WHITE };
        p.panel = p.bg;
        p.border = if dark { tint(34, 7) } else { tint(235, 6) };
        p.hover = if dark { p.border } else { tint(250, 6) };
        p.sel = if dark { tint(22, 20) } else { tint(255, 16) };
        p
    }
    #[cfg(not(target_arch = "wasm32"))]
    base
}

fn base_palette(dark: bool) -> Pal {
    let c = |r, g, b| Color32::from_rgb(r, g, b);
    if dark {
        Pal {
            bg: c(0x0e, 0x11, 0x16),
            surface: c(0x16, 0x1a, 0x21),
            panel: c(0x13, 0x17, 0x1e),
            border: c(0x24, 0x29, 0x33),
            ink: c(0xe6, 0xe1, 0xd7),
            dim: c(0xa8, 0xa2, 0x96),
            muted: c(0x8a, 0x83, 0x75),
            accent: c(0xe0, 0xa8, 0x4e),
            accent_ink: c(0x0e, 0x11, 0x16),
            hover: c(0x24, 0x29, 0x33),
            sel: c(0x43, 0x35, 0x22),
            err: c(0xe0, 0x75, 0x75),
            ok: c(0x8a, 0xb5, 0x6b),
            warn: c(0xd4, 0xa2, 0x4a),
        }
    } else {
        Pal {
            bg: c(0xfb, 0xfa, 0xf8),
            surface: c(0xff, 0xff, 0xff),
            panel: c(0xfb, 0xfa, 0xf8),
            border: c(0xe2, 0xdf, 0xd5),
            ink: c(0x1a, 0x1d, 0x21),
            dim: c(0x57, 0x60, 0x6a),
            muted: c(0x6e, 0x6a, 0x60),
            accent: c(0x8c, 0x54, 0x08),
            accent_ink: c(0xff, 0xff, 0xff),
            hover: c(0xee, 0xec, 0xe4),
            sel: c(0xf4, 0xe5, 0xcc),
            err: c(0xb4, 0x26, 0x1e),
            ok: c(0x2e, 0x7d, 0x32),
            warn: c(0x8a, 0x6d, 0x15),
        }
    }
}

pub fn apply_visuals(ctx: &egui::Context, theme: usize) {
    let th = &syntax::THEMES[theme.min(syntax::THEMES.len() - 1)];
    let dark = th.dark;
    let p = pal(dark);
    let mut v = if dark { egui::Visuals::dark() } else { egui::Visuals::light() };
    v.panel_fill = p.surface;
    v.window_fill = p.panel;
    v.extreme_bg_color = th.bg;
    v.faint_bg_color = p.hover;
    v.override_text_color = Some(p.ink);
    v.hyperlink_color = p.accent;
    v.window_stroke = Stroke::new(1.0, p.border);
    v.window_corner_radius = egui::CornerRadius::same(4);
    v.menu_corner_radius = egui::CornerRadius::same(3);
    // Soft shadow: 0 2px 8px rgba(0, 0, 0, 0.08), a little deeper in the dark theme.
    v.window_shadow = egui::Shadow { offset: [0, 2], blur: 8, spread: 0, color: Color32::from_black_alpha(if dark { 90 } else { 20 }) };
    v.popup_shadow = v.window_shadow;
    v.selection.bg_fill = p.sel;
    v.slider_trailing_fill = true;
    v.selection.stroke = Stroke::new(1.0, p.accent);
    let r = egui::CornerRadius::same(3);
    for w in [&mut v.widgets.noninteractive, &mut v.widgets.inactive, &mut v.widgets.hovered, &mut v.widgets.active, &mut v.widgets.open] {
        w.corner_radius = r;
    }
    v.widgets.noninteractive.bg_stroke = Stroke::new(1.0, p.border);
    v.widgets.noninteractive.fg_stroke = Stroke::new(1.0, p.dim);
    v.widgets.inactive.bg_fill = p.hover;
    v.widgets.inactive.weak_bg_fill = Color32::TRANSPARENT;
    v.widgets.inactive.bg_stroke = Stroke::NONE;
    v.widgets.inactive.fg_stroke = Stroke::new(1.0, p.ink);
    v.widgets.hovered.bg_fill = p.hover;
    v.widgets.hovered.weak_bg_fill = p.hover;
    v.widgets.hovered.bg_stroke = Stroke::new(1.0, p.border);
    v.widgets.hovered.fg_stroke = Stroke::new(1.0, p.ink);
    v.widgets.active.bg_fill = p.accent;
    v.widgets.active.weak_bg_fill = p.sel;
    v.widgets.active.bg_stroke = Stroke::new(1.0, p.accent);
    v.widgets.active.fg_stroke = Stroke::new(1.0, p.ink);
    v.widgets.open.weak_bg_fill = p.sel;
    v.widgets.open.bg_stroke = Stroke::new(1.0, p.border);
    ctx.set_visuals(v);
    ctx.global_style_mut(|st| {
        st.spacing.item_spacing = egui::vec2(8.0, 4.0);
        st.spacing.button_padding = egui::vec2(10.0, 4.0);
        st.spacing.menu_margin = Margin::symmetric(6, 6);
        st.spacing.interact_size.y = 28.0;
        st.spacing.slider_rail_height = 2.0;
        use egui::{FontFamily::Proportional, TextStyle};
        // Compact monospace type: 13 body, 11.5 caption, 16 headings.
        st.text_styles.insert(TextStyle::Body, FontId::new(13.0, Proportional));
        st.text_styles.insert(TextStyle::Button, FontId::new(13.0, egui::FontFamily::Name("medium".into())));
        st.text_styles.insert(TextStyle::Small, FontId::new(11.5, Proportional));
        st.text_styles.insert(TextStyle::Heading, FontId::new(16.0, egui::FontFamily::Name("strong".into())));
    });
}

/// Highlight ranges are byte ranges with a background colour; they must not overlap.
fn build_job(text: &str, spans: &[Span], highlights: &[(usize, usize, Color32)], font: &FontId, theme: usize, wrap_width: f32) -> LayoutJob {
    let mut job = LayoutJob::default();
    job.wrap.max_width = wrap_width;
    job.break_on_newline = true;
    let mut cuts: Vec<usize> = vec![0, text.len()];
    for s in spans {
        cuts.push(s.start);
        cuts.push(s.end);
    }
    for m in highlights {
        cuts.push(m.0);
        cuts.push(m.1);
    }
    cuts.retain(|c| *c <= text.len() && text.is_char_boundary(*c));
    cuts.sort_unstable();
    cuts.dedup();
    let (mut si, mut hi) = (0, 0);
    for w in cuts.windows(2) {
        let (p, q) = (w[0], w[1]);
        if p == q {
            continue;
        }
        while si < spans.len() && spans[si].end <= p {
            si += 1;
        }
        let kind = if si < spans.len() && spans[si].start <= p { spans[si].kind } else { Kind::Normal };
        while hi < highlights.len() && highlights[hi].1 <= p {
            hi += 1;
        }
        let bg = if hi < highlights.len() && highlights[hi].0 <= p { highlights[hi].2 } else { Color32::TRANSPARENT };
        job.append(&text[p..q], 0.0, TextFormat { font_id: font.clone(), color: syntax::color(kind, theme), background: bg, ..Default::default() });
    }
    if job.sections.is_empty() {
        job.append("", 0.0, TextFormat { font_id: font.clone(), color: syntax::color(Kind::Normal, theme), ..Default::default() });
    }
    job
}

/// Sort highlight candidates (start, end, colour, priority) and drop the ones that overlap an earlier one.
fn resolve_highlights(mut v: Vec<(usize, usize, Color32, u8)>) -> Vec<(usize, usize, Color32)> {
    v.sort_by_key(|h| (h.0, h.3));
    let mut out: Vec<(usize, usize, Color32)> = Vec::with_capacity(v.len());
    let mut last = 0;
    for (s, e, c, _) in v {
        if s >= last && e > s {
            out.push((s, e, c));
            last = e;
        }
    }
    out
}

pub fn mark_color(style: u8, dark: bool) -> Color32 {
    let light = [(0xff, 0xb0, 0x60), (0x70, 0xe0, 0xff), (0x90, 0xe8, 0x90), (0xff, 0x90, 0xe0), (0xd0, 0xa8, 0xff)];
    let dk = [(0xa0, 0x5a, 0x10), (0x10, 0x70, 0x90), (0x20, 0x70, 0x20), (0x90, 0x30, 0x80), (0x60, 0x40, 0xa0)];
    let t = if dark { dk } else { light }[(style.max(1) as usize - 1).min(4)];
    Color32::from_rgb(t.0, t.1, t.2)
}

/// Keep bookmarks and change marks attached to their text when lines are added or removed.
fn shift_lines(doc: &mut crate::doc::Doc, cursor_line: usize, delta: isize) {
    let shift = |set: &std::collections::BTreeSet<usize>| -> std::collections::BTreeSet<usize> {
        set.iter()
            .filter_map(|&l| {
                if delta > 0 {
                    Some(if l as isize > cursor_line as isize - delta { l + delta as usize } else { l })
                } else {
                    let gone = (-delta) as usize;
                    if l > cursor_line && l <= cursor_line + gone {
                        None
                    } else if l > cursor_line + gone {
                        Some(l - gone)
                    } else {
                        Some(l)
                    }
                }
            })
            .collect()
    };
    doc.bookmarks = shift(&doc.bookmarks);
    doc.saved_changes = shift(&doc.saved_changes);
}

impl NotepadApp {
    pub fn handle_shortcuts(&mut self, ctx: &egui::Context) -> Vec<Cmd> {
        let mut v = Vec::new();
        let c = Modifiers::COMMAND;
        let cs = Modifiers::COMMAND | Modifiers::SHIFT;
        let ca = Modifiers::COMMAND | Modifiers::ALT;
        ctx.input_mut(|i| {
            let mut k = |m: Modifiers, key: Key, cmd: Cmd| {
                if i.consume_key(m, key) {
                    v.push(cmd);
                }
            };
            k(cs, Key::R, Cmd::MacroRecord);
            k(cs, Key::P, Cmd::MacroPlay);
            k(Modifiers::NONE, Key::F5, Cmd::RunDialog);
            k(Modifiers::SHIFT, Key::F4, Cmd::PrevResult);
            k(Modifiers::NONE, Key::F4, Cmd::NextResult);
            k(ca, Key::I, Cmd::IncrementalSearch);
            k(Modifiers::ALT, Key::C, Cmd::ColumnEditor);
            k(cs, Key::F3, Cmd::SelectFindPrev);
            k(c, Key::F3, Cmd::SelectFindNext);
            k(c, Key::B, Cmd::GotoBrace);
            k(c, Key::M, Cmd::MarkDialog);
            k(c, Key::Enter, Cmd::WordComplete);
            k(cs, Key::S, Cmd::SaveAll);
            k(ca, Key::S, Cmd::SaveAs);
            k(c, Key::S, Cmd::Save);
            k(cs, Key::W, Cmd::CloseAll);
            k(c, Key::W, Cmd::Close);
            k(c, Key::N, Cmd::New);
            k(c, Key::O, Cmd::Open);
            k(cs, Key::F, Cmd::FindInFiles);
            k(c, Key::F, Cmd::Find);
            k(c, Key::H, Cmd::Replace);
            k(c, Key::G, Cmd::GotoLine);
            k(Modifiers::SHIFT, Key::F3, Cmd::FindPrev);
            k(Modifiers::NONE, Key::F3, Cmd::FindNext);
            k(c, Key::D, Cmd::DupLine);
            k(c, Key::L, Cmd::DelLine);
            k(cs, Key::ArrowUp, Cmd::MoveUp);
            k(cs, Key::ArrowDown, Cmd::MoveDown);
            k(c, Key::J, Cmd::JoinLines);
            k(cs, Key::U, Cmd::Case(CaseMode2::Upper));
            k(c, Key::U, Cmd::Case(CaseMode2::Lower));
            k(c, Key::Q, Cmd::ToggleComment);
            k(c, Key::F2, Cmd::ToggleBookmark);
            k(Modifiers::SHIFT, Key::F2, Cmd::PrevBookmark);
            k(Modifiers::NONE, Key::F2, Cmd::NextBookmark);
            k(c, Key::PageDown, Cmd::NextTab);
            k(c, Key::PageUp, Cmd::PrevTab);
            k(c, Key::Equals, Cmd::ZoomIn);
            k(c, Key::Plus, Cmd::ZoomIn);
            k(c, Key::Minus, Cmd::ZoomOut);
            k(c, Key::Num0, Cmd::ZoomReset);
            k(c, Key::Num1, Cmd::TabN(0));
            k(c, Key::Num2, Cmd::TabN(1));
            k(c, Key::Num3, Cmd::TabN(2));
            k(c, Key::Num4, Cmd::TabN(3));
            k(c, Key::Num5, Cmd::TabN(4));
            k(c, Key::Num6, Cmd::TabN(5));
            k(c, Key::Num7, Cmd::TabN(6));
            k(c, Key::Num8, Cmd::TabN(7));
            k(c, Key::Num9, Cmd::TabN(8));
            k(Modifiers::NONE, Key::F11, Cmd::Fullscreen);
            k(Modifiers::NONE, Key::F12, Cmd::DistractionFree);
        });
        let zoom = ctx.input(|i| i.zoom_delta());
        if (zoom - 1.0).abs() > 0.001 {
            self.settings.font_size = (self.settings.font_size * zoom).clamp(6.0, 48.0);
        }
        if self.find.open && ctx.input_mut(|i| i.consume_key(Modifiers::NONE, Key::Escape)) {
            self.find.open = false;
            self.focus_editor = true;
        }
        v
    }

    pub fn menu_bar(&mut self, ui: &mut Ui, cmds: &mut Vec<Cmd>) {
        ui.horizontal(|ui| {
            ui.spacing_mut().item_spacing.x = 0.0;
            let width = (ui.available_width() - 38.0).max(80.0);
            ui.allocate_ui(egui::vec2(width, 28.0), |ui| {
                ScrollArea::horizontal()
                    .id_salt("ribbon-tabs")
                    .auto_shrink([false, true])
                    .scroll_bar_visibility(egui::scroll_area::ScrollBarVisibility::AlwaysHidden)
                    .show(ui, |ui| {
                        egui::MenuBar::new().ui(ui, |ui| {
                            ui.add_space(6.0);
                            ui.spacing_mut().item_spacing.x = 18.0;
                            let s = self.settings.clone();
                            let cur = &self.docs[self.active];
                            let (cur_ro, cur_pinned, cur_monitor, cur_lang, cur_enc, cur_eol) = (cur.read_only, cur.pinned, cur.monitor, cur.lang, cur.encoding, cur.eol);
                            let recording = self.ex.rec.is_some();
                            let file = ui.menu_button(RichText::new("File").color(pal(s.dark).accent), |ui| {
                                item(ui, cmds, "New", "Ctrl+N", Cmd::New);
                                item(ui, cmds, "Open...", "Ctrl+O", Cmd::Open);
                                item(ui, cmds, "Open Containing Folder", "", Cmd::OpenContainingFolder);
                                item(ui, cmds, "Open Folder as Workspace...", "", Cmd::OpenWorkspace);
                                item(ui, cmds, "Open in Default Viewer", "", Cmd::OpenDefaultViewer);
                                item(ui, cmds, "Restore Recent Closed File", "", Cmd::RestoreClosed);
                                ui.separator();
                                item(ui, cmds, "Save", "Ctrl+S", Cmd::Save);
                                item(ui, cmds, "Save As...", "Ctrl+Alt+S", Cmd::SaveAs);
                                item(ui, cmds, "Save a Copy As...", "", Cmd::SaveCopyAs);
                                item(ui, cmds, "Save All", "Ctrl+Shift+S", Cmd::SaveAll);
                                item(ui, cmds, "Rename...", "", Cmd::RenameFile);
                                item(ui, cmds, "Move to Recycle Bin", "", Cmd::MoveToTrash);
                                ui.separator();
                                item(ui, cmds, "Close", "Ctrl+W", Cmd::Close);
                                item(ui, cmds, "Close All", "Ctrl+Shift+W", Cmd::CloseAll);
                                ui.menu_button("Close Multiple Documents", |ui| {
                                    item(ui, cmds, "Close All BUT Current Document", "", Cmd::CloseOthers);
                                    item(ui, cmds, "Close All BUT Pinned Documents", "", Cmd::CloseButPinned);
                                    item(ui, cmds, "Close All to the Left", "", Cmd::CloseLeft);
                                    item(ui, cmds, "Close All to the Right", "", Cmd::CloseToRight);
                                    item(ui, cmds, "Close All Unchanged", "", Cmd::CloseUnchanged);
                                });
                                item(ui, cmds, "Reload from Disk", "", Cmd::Reload);
                                ui.separator();
                                item(ui, cmds, "Load Session...", "", Cmd::LoadSession);
                                item(ui, cmds, "Save Session...", "", Cmd::SaveSession);
                                item(ui, cmds, "Summary...", "", Cmd::Summary);
                                ui.separator();
                                ui.menu_button("Recent Files", |ui| {
                                    if s.recent.is_empty() {
                                        ui.add_enabled(false, Button::new("(empty)"));
                                    }
                                    for (i, r) in s.recent.iter().enumerate() {
                                        if ui.button(format!("{}: {r}", i + 1)).clicked() {
                                            cmds.push(Cmd::OpenRecent(i));
                                            ui.close();
                                        }
                                    }
                                    if !s.recent.is_empty() {
                                        ui.separator();
                                        item(ui, cmds, "Open All Recent Files", "", Cmd::OpenAllRecent);
                                        item(ui, cmds, "Empty Recent Files List", "", Cmd::ClearRecent);
                                    }
                                });
                                if !cfg!(target_arch = "wasm32") {
                                    ui.separator();
                                    item(ui, cmds, "Exit", "", Cmd::Exit);
                                }
                            });
                            let rect = file.response.rect;
                            ui.painter().hline(rect.x_range(),rect.bottom()+3.0,Stroke::new(3.0,pal(s.dark).accent));
                            ui.menu_button("Edit", |ui| {
                                item(ui, cmds, "Undo", "Ctrl+Z", Cmd::Undo);
                                item(ui, cmds, "Redo", "Ctrl+Y", Cmd::Redo);
                                ui.separator();
                                item(ui, cmds, "Cut", "Ctrl+X", Cmd::Cut);
                                item(ui, cmds, "Copy", "Ctrl+C", Cmd::Copy);
                                item(ui, cmds, "Paste", "Ctrl+V", Cmd::Paste);
                                item(ui, cmds, "Delete", "Del", Cmd::Delete);
                                item(ui, cmds, "Select All", "Ctrl+A", Cmd::SelectAll);
                                item(ui, cmds, "Begin/End Select", "", Cmd::BeginEndSelect);
                                ui.separator();
                                ui.menu_button("Insert", |ui| {
                                    item(ui, cmds, "Date Time (short)", "", Cmd::DateShort);
                                    item(ui, cmds, "Date Time (long)", "", Cmd::DateLong);
                                    item(ui, cmds, "Date Time (customized)", "", Cmd::DateCustom);
                                });
                                ui.menu_button("Copy to Clipboard", |ui| {
                                    item(ui, cmds, "Copy Current Full File Path", "", Cmd::CopyPath);
                                    item(ui, cmds, "Copy Current Filename", "", Cmd::CopyName);
                                    item(ui, cmds, "Copy Current Dir. Path", "", Cmd::CopyDir);
                                    item(ui, cmds, "Copy All Filenames", "", Cmd::CopyAllNames);
                                    item(ui, cmds, "Copy All File Paths", "", Cmd::CopyAllPaths);
                                });
                                ui.menu_button("Indent", |ui| {
                                    item(ui, cmds, "Increase Line Indent", "Tab", Cmd::Indent);
                                    item(ui, cmds, "Decrease Line Indent", "Shift+Tab", Cmd::Unindent);
                                });
                                ui.menu_button("Convert Case to", |ui| {
                                    item(ui, cmds, "UPPERCASE", "Ctrl+Shift+U", Cmd::Case(CaseMode2::Upper));
                                    item(ui, cmds, "lowercase", "Ctrl+U", Cmd::Case(CaseMode2::Lower));
                                    item(ui, cmds, "Proper Case", "", Cmd::Case(CaseMode2::Proper));
                                    item(ui, cmds, "Proper Case (blend)", "", Cmd::Case(CaseMode2::ProperBlend));
                                    item(ui, cmds, "Sentence case", "", Cmd::Case(CaseMode2::Sentence));
                                    item(ui, cmds, "Sentence case (blend)", "", Cmd::Case(CaseMode2::SentenceBlend));
                                    item(ui, cmds, "iNVERT cASE", "", Cmd::Case(CaseMode2::Invert));
                                    item(ui, cmds, "ranDOm CasE", "", Cmd::Case(CaseMode2::Random));
                                });
                                ui.menu_button("Line Operations", |ui| {
                                    item(ui, cmds, "Duplicate Current Line", "Ctrl+D", Cmd::DupLine);
                                    item(ui, cmds, "Remove Duplicate Lines", "", Cmd::RemoveDup);
                                    item(ui, cmds, "Remove Consecutive Duplicate Lines", "", Cmd::RemoveConsecDup);
                                    item(ui, cmds, "Split Lines", "", Cmd::SplitLines);
                                    item(ui, cmds, "Join Lines", "Ctrl+J", Cmd::JoinLines);
                                    item(ui, cmds, "Move Up Current Line", "Ctrl+Shift+Up", Cmd::MoveUp);
                                    item(ui, cmds, "Move Down Current Line", "Ctrl+Shift+Down", Cmd::MoveDown);
                                    item(ui, cmds, "Delete Current Line", "Ctrl+L", Cmd::DelLine);
                                    item(ui, cmds, "Insert Blank Line Above Current", "", Cmd::BlankAbove);
                                    item(ui, cmds, "Insert Blank Line Below Current", "", Cmd::BlankBelow);
                                    ui.separator();
                                    for (label, m) in [
                                        ("Sort Lines Lexicographically Ascending", SortMode::Asc),
                                        ("Sort Lines Lexicographically Descending", SortMode::Desc),
                                        ("Sort Lines Lex. Ascending Ignoring Case", SortMode::AscNoCase),
                                        ("Sort Lines Lex. Descending Ignoring Case", SortMode::DescNoCase),
                                        ("Sort Lines In Locale Order Ascending", SortMode::Locale),
                                        ("Sort Lines In Locale Order Descending", SortMode::LocaleDesc),
                                        ("Sort Lines By Length Ascending", SortMode::ByLength),
                                        ("Sort Lines By Length Descending", SortMode::ByLengthDesc),
                                        ("Sort Lines As Integers Ascending", SortMode::Numeric),
                                        ("Sort Lines As Integers Descending", SortMode::NumericDesc),
                                        ("Sort Lines As Decimals (Dot) Ascending", SortMode::DecimalDot),
                                        ("Sort Lines As Decimals (Dot) Descending", SortMode::DecimalDotDesc),
                                        ("Sort Lines As Decimals (Comma) Ascending", SortMode::DecimalComma),
                                        ("Sort Lines As Decimals (Comma) Descending", SortMode::DecimalCommaDesc),
                                        ("Reverse Line Order", SortMode::Reverse),
                                        ("Randomize Line Order", SortMode::Random),
                                    ] {
                                        item(ui, cmds, label, "", Cmd::Sort(m));
                                    }
                                });
                                ui.menu_button("Comment/Uncomment", |ui| {
                                    item(ui, cmds, "Toggle Single Line Comment", "Ctrl+Q", Cmd::ToggleComment);
                                    item(ui, cmds, "Block Comment", "", Cmd::BlockComment);
                                    item(ui, cmds, "Block Uncomment", "", Cmd::BlockUncomment);
                                });
                                ui.menu_button("Auto-Completion", |ui| {
                                    item(ui, cmds, "Word Completion", "Ctrl+Enter", Cmd::WordComplete);
                                    check(ui, cmds, "Auto-close brackets and quotes", "", s.auto_close, Cmd::AutoClose);
                                });
                                ui.menu_button("EOL Conversion", |ui| {
                                    for e in [crate::doc::Eol::Crlf, crate::doc::Eol::Lf, crate::doc::Eol::Cr] {
                                        check(ui, cmds, e.label(), "", cur_eol == e, Cmd::SetEol(e));
                                    }
                                });
                                ui.menu_button("Blank Operations", |ui| {
                                    item(ui, cmds, "Trim Trailing Space", "", Cmd::Trim(TrimMode2::Trailing));
                                    item(ui, cmds, "Trim Leading Space", "", Cmd::Trim(TrimMode2::Leading));
                                    item(ui, cmds, "Trim Leading and Trailing Space", "", Cmd::Trim(TrimMode2::Both));
                                    item(ui, cmds, "EOL to Space", "", Cmd::TrimEol(false));
                                    item(ui, cmds, "Trim both and EOL to Space", "", Cmd::TrimEol(true));
                                    item(ui, cmds, "Remove Unnecessary Blank and EOL", "", Cmd::RemoveBlank);
                                    item(ui, cmds, "Remove Empty Lines", "", Cmd::RemoveEmpty);
                                    item(ui, cmds, "Remove Empty Lines (Containing Blank characters)", "", Cmd::RemoveBlank);
                                    item(ui, cmds, "TAB to Space", "", Cmd::TabsToSpaces);
                                    item(ui, cmds, "Space to TAB (All)", "", Cmd::SpacesToTabsAll);
                                    item(ui, cmds, "Space to TAB (Leading)", "", Cmd::SpacesToTabs);
                                });
                                ui.menu_button("On Selection", |ui| {
                                    item(ui, cmds, "Search on Internet", "", Cmd::SearchWeb);
                                    item(ui, cmds, "Open File", "", Cmd::OpenSelectedFile);
                                    item(ui, cmds, "Open Containing Folder", "", Cmd::OpenContainingFolder);
                                    item(ui, cmds, "Redact Selection \u{2588}", "", Cmd::Redact(false));
                                    item(ui, cmds, "Redact Selection \u{25CF}", "", Cmd::Redact(true));
                                });
                                item(ui, cmds, "Column Editor...", "Alt+C", Cmd::ColumnEditor);
                                item(ui, cmds, "Clipboard History", "", Cmd::ToggleClip);
                                item(ui, cmds, "Character Panel", "", Cmd::ToggleChar);
                                ui.separator();
                                ui.menu_button("Read-Only", |ui| {
                                    check(ui, cmds, "Read-Only on Current Document", "", cur_ro, Cmd::ToggleReadOnly);
                                    item(ui, cmds, "Read-Only for All Documents", "", Cmd::ReadOnlyAll(true));
                                    item(ui, cmds, "Clear Read-Only for All Documents", "", Cmd::ReadOnlyAll(false));
                                });
                            });
                            ui.menu_button("Search", |ui| {
                                item(ui, cmds, "Find...", "Ctrl+F", Cmd::Find);
                                item(ui, cmds, "Find in Files...", "Ctrl+Shift+F", Cmd::FindInFiles);
                                item(ui, cmds, "Find Next", "F3", Cmd::FindNext);
                                item(ui, cmds, "Find Previous", "Shift+F3", Cmd::FindPrev);
                                item(ui, cmds, "Select and Find Next", "Ctrl+F3", Cmd::SelectFindNext);
                                item(ui, cmds, "Select and Find Previous", "Ctrl+Shift+F3", Cmd::SelectFindPrev);
                                item(ui, cmds, "Replace...", "Ctrl+H", Cmd::Replace);
                                item(ui, cmds, "Incremental Search", "Ctrl+Alt+I", Cmd::IncrementalSearch);
                                item(ui, cmds, "Search Results Window", "", Cmd::ShowResults);
                                item(ui, cmds, "Next Search Result", "F4", Cmd::NextResult);
                                item(ui, cmds, "Previous Search Result", "Shift+F4", Cmd::PrevResult);
                                item(ui, cmds, "Go to...", "Ctrl+G", Cmd::GotoLine);
                                item(ui, cmds, "Go to Matching Brace", "Ctrl+B", Cmd::GotoBrace);
                                item(ui, cmds, "Select All In-between {} [] or ()", "", Cmd::SelectInBrackets);
                                item(ui, cmds, "Mark...", "Ctrl+M", Cmd::MarkDialog);
                                item(ui, cmds, "Find characters in range...", "", Cmd::FindCharsInRange);
                                ui.separator();
                                ui.menu_button("Change History", |ui| {
                                    item(ui, cmds, "Go to Next Change", "", Cmd::NextChange);
                                    item(ui, cmds, "Go to Previous Change", "", Cmd::PrevChange);
                                    item(ui, cmds, "Clear Change History", "", Cmd::ClearChanges);
                                });
                                ui.menu_button("Style All Occurrences of Token", |ui| {
                                    for n in 1..=5u8 {
                                        item(ui, cmds, &format!("Using {} Style", ["1st", "2nd", "3rd", "4th", "5th"][n as usize - 1]), "", Cmd::MarkStyle(n));
                                    }
                                });
                                ui.menu_button("Clear Style", |ui| {
                                    for n in 1..=5u8 {
                                        item(ui, cmds, &format!("Clear {} Style", ["1st", "2nd", "3rd", "4th", "5th"][n as usize - 1]), "", Cmd::ClearMarkStyle(n));
                                    }
                                    item(ui, cmds, "Clear All Styles", "", Cmd::ClearAllMarks);
                                });
                                ui.menu_button("Bookmark", |ui| {
                                    item(ui, cmds, "Toggle Bookmark", "Ctrl+F2", Cmd::ToggleBookmark);
                                    item(ui, cmds, "Next Bookmark", "F2", Cmd::NextBookmark);
                                    item(ui, cmds, "Previous Bookmark", "Shift+F2", Cmd::PrevBookmark);
                                    item(ui, cmds, "Clear All Bookmarks", "", Cmd::ClearBookmarks);
                                    item(ui, cmds, "Cut Bookmarked Lines", "", Cmd::CutBookmarked);
                                    item(ui, cmds, "Copy Bookmarked Lines", "", Cmd::CopyBookmarked);
                                    item(ui, cmds, "Paste to (Replace) Bookmarked Lines", "", Cmd::PasteBookmarked);
                                    item(ui, cmds, "Remove Bookmarked Lines", "", Cmd::DeleteBookmarked);
                                    item(ui, cmds, "Remove Non-Bookmarked Lines", "", Cmd::RemoveNonBookmarked);
                                    item(ui, cmds, "Inverse Bookmark", "", Cmd::InverseBookmarks);
                                });
                            });
                            ui.menu_button("View", |ui| {
                                item(ui, cmds, "Toggle Full Screen Mode", "F11", Cmd::Fullscreen);
                                item(ui, cmds, "Distraction Free Mode", "F12", Cmd::DistractionFree);
                                check(ui, cmds, "Always on Top", "", s.always_on_top, Cmd::AlwaysOnTop);
                                check(ui, cmds, "Post-It", "", self.ex.postit, Cmd::PostIt);
                                ui.separator();
                                ui.menu_button("Show Symbol", |ui| {
                                    check(ui, cmds, "Show Space and Tab", "", s.whitespace, Cmd::ToggleWhitespace);
                                    check(ui, cmds, "Show End of Line", "", s.eol_marks, Cmd::ToggleEolMarks);
                                    check(ui, cmds, "Show Wrap Symbol", "", s.wrap_symbol, Cmd::WrapSymbol);
                                    check(ui, cmds, "Show Indent Guide", "", s.indent_guides, Cmd::IndentGuides);
                                    check(ui, cmds, "Show Line Numbers", "", s.line_numbers, Cmd::ToggleLineNumbers);
                                    check(ui, cmds, "Show Change History Margin", "", s.change_margin, Cmd::ChangeMargin);
                                });
                                check(ui, cmds, "Word wrap", "", s.wrap, Cmd::ToggleWrap);
                                ui.menu_button("Zoom", |ui| {
                                    item(ui, cmds, "Zoom In", "Ctrl+=", Cmd::ZoomIn);
                                    item(ui, cmds, "Zoom Out", "Ctrl+-", Cmd::ZoomOut);
                                    item(ui, cmds, "Restore Default Zoom", "Ctrl+0", Cmd::ZoomReset);
                                });
                                ui.menu_button("Move/Clone Current Document", |ui| {
                                    item(ui, cmds, "Clone to Other View", "", Cmd::CloneToOtherView);
                                    item(ui, cmds, "Close Other View", "", Cmd::CloseOtherView);
                                });
                                ui.menu_button("Tab", |ui| {
                                    item(ui, cmds, "First Tab", "", Cmd::TabFirst);
                                    for n in 0..9u8 {
                                        item(ui, cmds, &format!("Tab {}", n + 1), &format!("Ctrl+{}", n + 1), Cmd::TabN(n));
                                    }
                                    item(ui, cmds, "Last Tab", "", Cmd::TabLast);
                                    item(ui, cmds, "Next Tab", "Ctrl+PgDn", Cmd::NextTab);
                                    item(ui, cmds, "Previous Tab", "Ctrl+PgUp", Cmd::PrevTab);
                                    item(ui, cmds, "Move Tab Forward", "", Cmd::MoveTabFwd);
                                    item(ui, cmds, "Move Tab Backward", "", Cmd::MoveTabBack);
                                    check(ui, cmds, "Pin Tab", "", cur_pinned, Cmd::PinTab);
                                    ui.separator();
                                    for n in 1..=5u8 {
                                        item(ui, cmds, &format!("Apply Color {n}"), "", Cmd::TabColor(n));
                                    }
                                    item(ui, cmds, "Remove Color", "", Cmd::TabColor(0));
                                });
                                ui.separator();
                                check(ui, cmds, "Show File ribbon", "", s.show_toolbar, Cmd::ToggleToolbar);
                                check(ui, cmds, "Show Tab Bar", "", s.show_tabs, Cmd::ToggleTabs);
                                check(ui, cmds, "Show Status Bar", "", s.show_status, Cmd::ToggleStatus);
                                ui.separator();
                                check(ui, cmds, "Document Map", "", s.show_doc_map, Cmd::ToggleDocMap);
                                check(ui, cmds, "Document List", "", s.show_doc_list, Cmd::ToggleDocList);
                                check(ui, cmds, "Function List", "", s.show_func_list, Cmd::ToggleFuncList);
                                check(ui, cmds, "Folder as Workspace", "", s.show_workspace, Cmd::ToggleWorkspace);
                                ui.separator();
                                check(ui, cmds, "Monitoring (tail -f)", "", cur_monitor, Cmd::Monitoring);
                                check(ui, cmds, "Dark Mode", "", s.dark, Cmd::ToggleDark);
                            });
                            ui.menu_button("Language", |ui| {
                                ui.set_min_width(200.0);
                                for l in ALL_LANGS {
                                    check(ui, cmds, l.menu_name(), "", cur_lang == *l, Cmd::SetLang(*l));
                                }
                            });
                            ui.menu_button("Tools", |ui| {
                                ui.set_min_width((ui.ctx().content_rect().width() - 24.).clamp(1., 340.));
                                for (i, n) in crate::tools::HASHES.iter().enumerate() {
                                    if ui.button(format!("{n}...")).clicked() {
                                        self.ex.hash.kind = i;
                                        cmds.push(Cmd::HashDialog);
                                        ui.close();
                                    }
                                }
                                ui.menu_button("Encoding", |ui| {
                                    for e in ALL_ENCODINGS {
                                        check(ui, cmds, &e.label(), "", cur_enc == *e, Cmd::Reinterpret(*e));
                                    }
                                    ui.menu_button("Character sets", |ui| {
                                        let mut group = "";
                                        for (i, (g, label, _)) in crate::doc::CHARSETS.iter().enumerate() {
                                            if *g != group {
                                                if !group.is_empty() {
                                                    ui.separator();
                                                }
                                                ui.weak(*g);
                                                group = g;
                                            }
                                            check(ui, cmds, label, "", cur_enc == Encoding::Legacy(i as u8), Cmd::Reinterpret(Encoding::Legacy(i as u8)));
                                        }
                                    });
                                    ui.separator();
                                    for e in ALL_ENCODINGS {
                                        item(ui, cmds, &format!("Convert to {}", e.label()), "", Cmd::SetEnc(*e));
                                    }
                                });
                                ui.menu_button("Settings", |ui| {
                                    item(ui, cmds, "Preferences...", "", Cmd::Preferences);
                                    item(ui, cmds, "Style Configurator...", "", Cmd::StyleConfig);
                                    item(ui, cmds, "Shortcut Mapper...", "", Cmd::ShortcutList);
                                });
                                ui.menu_button("Macro", |ui| {
                                    if recording {
                                        item(ui, cmds, "Stop Recording", "Ctrl+Shift+R", Cmd::MacroStop);
                                    } else {
                                        item(ui, cmds, "Start Recording", "Ctrl+Shift+R", Cmd::MacroRecord);
                                    }
                                    item(ui, cmds, "Playback", "Ctrl+Shift+P", Cmd::MacroPlay);
                                    item(ui, cmds, "Run a Macro Multiple Times...", "", Cmd::MacroRunMulti);
                                    item(ui, cmds, "Save Currently Recorded Macro", "", Cmd::MacroSave);
                                    if !self.ex.macros.is_empty() {
                                        ui.separator();
                                    }
                                    for (i, (name, _)) in self.ex.macros.iter().enumerate() {
                                        item(ui, cmds, name, "", Cmd::MacroPlaySaved(i));
                                    }
                                });
                                ui.menu_button("Run", |ui| {
                                    item(ui, cmds, "Run...", "F5", Cmd::RunDialog);
                                    if !s.run_cmds.is_empty() {
                                        ui.separator();
                                    }
                                    for (i, (name, _)) in s.run_cmds.iter().enumerate() {
                                        item(ui, cmds, name, "", Cmd::RunSaved(i));
                                    }
                                });
                                ui.menu_button("Window", |ui| {
                                    for (i, d) in self.docs.iter().enumerate() {
                                        let mark = if i == self.active { "\u{2714} " } else { "    " };
                                        let star = if d.modified { "*" } else { "" };
                                        if ui.button(format!("{mark}{}. {}{star}", i + 1, d.title)).clicked() {
                                            cmds.push(Cmd::Activate(i));
                                            ui.close();
                                        }
                                    }
                                });
                            });
                        });
                    });
            });
            self.ribbon_collapse(ui, cmds);
        });
    }

    pub fn tab_bar(&mut self, ui: &mut Ui, cmds: &mut Vec<Cmd>) {
        let dark = self.settings.dark;
        ScrollArea::horizontal().id_salt("tabs").auto_shrink([false, true]).scroll_bar_visibility(egui::scroll_area::ScrollBarVisibility::AlwaysHidden).show(ui, |ui| {
            ui.horizontal(|ui| {
                ui.spacing_mut().item_spacing.x = 4.0;
                for i in 0..self.docs.len() {
                    let d = &self.docs[i];
                    let active = i == self.active;
                    let pal = pal(dark);

                    let bg = if active { pal.sel } else { Color32::TRANSPARENT };
                    let frame = egui::Frame::new().fill(bg).inner_margin(Margin::symmetric(12, 2)).corner_radius(egui::CornerRadius::same(3));
                    let tab = frame
                        .show(ui, |ui| {
                            ui.horizontal(|ui| {
                                ui.spacing_mut().item_spacing.x = 5.0;
                                let stripe = [Color32::TRANSPARENT, Color32::from_rgb(0xe0, 0xa8, 0x4e), Color32::from_rgb(0x7f, 0xb2, 0xc9), Color32::from_rgb(0x8a, 0xb5, 0x6b), Color32::from_rgb(0xd9, 0x8c, 0x6a), Color32::from_rgb(0xb0, 0x9a, 0xe0)][d.color.min(5) as usize];
                                if d.color > 0 {
                                    let (r, _) = ui.allocate_exact_size(egui::vec2(3.0, 14.0), Sense::hover());
                                    ui.painter().rect_filled(r, 1.0, stripe);
                                }
                                if d.pinned {
                                    let (r, _) = ui.allocate_exact_size(egui::vec2(10.0, 14.0), Sense::hover());
                                    crate::icons::paint(ui, Rect::from_center_size(r.center(), egui::vec2(10.0, 10.0)), crate::icons::Icon::Pin, pal.muted);
                                } else if d.modified {
                                    let (r, _) = ui.allocate_exact_size(egui::vec2(10.0, 14.0), Sense::hover());
                                    ui.painter().circle_filled(r.center(), 3.0, pal.accent);
                                }
                                let mut t = RichText::new(&d.title).size(12.0);
                                if active {
                                    t = t.strong().color(pal.accent);
                                } else {
                                    t = t.color(pal.dim);
                                }
                                if d.read_only {
                                    t = t.italics();
                                }
                                let l = ui.add(egui::Label::new(t).sense(Sense::click()));
                                ui.add_space(15.0);
                                let x = crate::icons::close_x(ui);
                                (l, x)
                            })
                            .inner
                        });
                    let (l, x) = tab.inner;
                    if x.clicked() {
                        cmds.push(Cmd::Activate(i));
                        cmds.push(Cmd::Close);
                    } else if l.clicked() {
                        cmds.push(Cmd::Activate(i));
                    }
                    if l.middle_clicked() {
                        cmds.push(Cmd::Activate(i));
                        cmds.push(Cmd::Close);
                    }
                    if let Some(p) = &self.docs[i].path {
                        l.clone().on_hover_text(p.to_string_lossy());
                    }
                    l.context_menu(|ui| {
                        cmds.push(Cmd::Activate(i));
                        item(ui, cmds, "Close", "Ctrl+W", Cmd::Close);
                        item(ui, cmds, "Close All but This", "", Cmd::CloseOthers);
                        item(ui, cmds, "Close All to the Right", "", Cmd::CloseToRight);
                        item(ui, cmds, "Close All to the Left", "", Cmd::CloseLeft);
                        item(ui, cmds, "Pin Tab", "", Cmd::PinTab);
                        ui.menu_button("Apply Color", |ui| {
                            for n in 1..=5u8 {
                                item(ui, cmds, &format!("Color {n}"), "", Cmd::TabColor(n));
                            }
                            item(ui, cmds, "Remove Color", "", Cmd::TabColor(0));
                        });
                        ui.separator();
                        item(ui, cmds, "Open Containing Folder", "", Cmd::OpenContainingFolder);
                        item(ui, cmds, "Rename...", "", Cmd::RenameFile);
                        item(ui, cmds, "Clone to Other View", "", Cmd::CloneToOtherView);
                        ui.separator();
                        item(ui, cmds, "Save", "Ctrl+S", Cmd::Save);
                        item(ui, cmds, "Save As...", "", Cmd::SaveAs);
                        item(ui, cmds, "Reload from Disk", "", Cmd::Reload);
                        ui.separator();
                        item(ui, cmds, "Copy Full Path", "", Cmd::CopyPath);
                        item(ui, cmds, "Copy Filename", "", Cmd::CopyName);
                    });
                }
                if crate::icons::button(ui, crate::icons::Icon::New, "New (Ctrl+N)").clicked() {
                    cmds.push(Cmd::New);
                }
            });
        });
    }

    pub fn status_bar(&mut self, ui: &mut Ui, cmds: &mut Vec<Cmd>) {
        let p = pal(self.settings.dark);
        let compact = ui.available_width() < 720.;
        ui.style_mut().override_font_id = Some(FontId::proportional(11.));
        ui.visuals_mut().override_text_color = Some(p.muted);
        ui.spacing_mut().interact_size.y = 24.;
        let d = &self.docs[self.active];
        let (ln, col) = d.line_col(d.cursor.0);
        let (a, b) = d.sel();
        let sel_lines = if a == b { 0 } else { d.selected_text().matches('\n').count() + 1 };
        let len = d.char_count();
        ui.horizontal(|ui| {
            ui.spacing_mut().item_spacing.x = if compact { 5. } else { 12. };
            ui.label(format!("Ln {ln}, Col {col}"));
            if a != b {
                ui.label(format!("{} selected", b - a)).on_hover_text(format!("{sel_lines} lines"));
            } else if !compact {
                ui.label(format!("{len} characters"));
            }
            ui.with_layout(egui::Layout::right_to_left(Align::Center), |ui| {
                ui.spacing_mut().button_padding = egui::vec2(4., 2.);
                if ui.button(format!("{}%", (self.settings.font_size / 14.0 * 100.0).round() as u32)).on_hover_text("Reset zoom").clicked() {
                    cmds.push(Cmd::ZoomReset);
                }
                if ui.button("+").on_hover_text("Zoom in").clicked() { cmds.push(Cmd::ZoomIn); }
                if !compact {
                    let mut zoom = self.settings.font_size;
                    if ui.add(egui::Slider::new(&mut zoom, 6.0..=48.0).show_value(false)).changed() {
                        self.settings.font_size = zoom;
                    }
                }
                if ui.button("−").on_hover_text("Zoom out").clicked() { cmds.push(Cmd::ZoomOut); }
                if !compact {
                    ui.separator();
                    ui.label(d.lang.name());
                }
                if self.ex.rec.is_some() {
                    ui.separator();
                    ui.label(RichText::new("\u{25CF} REC").color(pal(self.settings.dark).err));
                }
                if !compact {
                    ui.separator();
                    ui.label(d.encoding.label());
                    ui.separator();
                    ui.label(d.eol.label());
                }
                if d.read_only {
                    ui.separator();
                    ui.label("Read-only");
                }
                if !self.find.status.is_empty() {
                    ui.separator();
                    ui.label(RichText::new(&self.find.status).color(pal(self.settings.dark).accent));
                }
            });
        });
    }

    /// One editor pane. `view` 0 is the main pane, 1 the split view.
    pub fn editor_ui(&mut self, ui: &mut Ui, idx: usize, view: usize) {
        let ctx = ui.ctx().clone();
        let s = self.settings.clone();
        let theme = s.theme;
        let dark = syntax::THEMES[theme.min(syntax::THEMES.len() - 1)].dark;
        let primary = view == 0;
        let font = FontId::monospace(s.font_size);
        let find_open = self.find.open && !self.find.query.is_empty();
        let query = self.find.query.clone();
        let opts = self.find.opts();
        let focus_request = primary && std::mem::take(&mut self.focus_editor);
        let find_focus = self.find.focus || self.goto.focus || self.ex.inc.focus;
        let recording = self.ex.rec.is_some();
        let mut rec_steps: Vec<crate::app2::MacroStep> = Vec::new();
        let id = Id::new(("editor", self.docs[idx].id, view));
        let has_focus = ctx.memory(|m| m.has_focus(id));

        if recording && primary && has_focus {
            ctx.input(|i| {
                for e in &i.events {
                    match e {
                        egui::Event::Text(t) => rec_steps.push(crate::app2::MacroStep::Text(t.clone())),
                        egui::Event::Key { key, pressed: true, modifiers, .. } if !modifiers.command && matches!(key, Key::Enter | Key::Backspace | Key::Delete | Key::ArrowLeft | Key::ArrowRight | Key::Home | Key::End) => {
                            rec_steps.push(crate::app2::MacroStep::Key(*key))
                        }
                        _ => {}
                    }
                }
            });
        }
        if primary && has_focus {
            // Copy / cut by keyboard also feed the clipboard history.
            let copied = ctx.input(|i| i.events.iter().any(|e| matches!(e, egui::Event::Copy | egui::Event::Cut)));
            if copied && self.docs[idx].has_selection() {
                let t = self.docs[idx].selected_text();
                self.push_clip(t);
            }
        }
        let doc = &mut self.docs[idx];

        // Keys that the editor itself handles (indent, auto indent).
        if has_focus && !doc.read_only {
            if ctx.input_mut(|i| i.consume_key(Modifiers::SHIFT, Key::Tab)) {
                text_ops::tab_key(doc, s.use_spaces, s.tab_size, true);
            } else if ctx.input_mut(|i| i.consume_key(Modifiers::NONE, Key::Tab)) {
                text_ops::tab_key(doc, s.use_spaces, s.tab_size, false);
            } else if s.auto_indent && ctx.input_mut(|i| i.consume_key(Modifiers::NONE, Key::Enter)) {
                text_ops::enter_key(doc);
            }
        }
        if primary {
            if let Some((a, b)) = doc.pending_sel.take() {
                let mut st = TextEdit::load_state(&ctx, id).unwrap_or_default();
                st.cursor.set_char_range(Some(CCursorRange::two(CCursor::new(a), CCursor::new(b))));
                st.store(&ctx, id);
            }
            if focus_request && !find_focus {
                ctx.memory_mut(|m| m.request_focus(id));
            }
        }

        // Cached syntax tokens, search matches and marks.
        let h = hash_str(&doc.text);
        let hl = match doc.hl_cache.take() {
            Some(c) if c.0 == h && c.1 == doc.lang => c,
            _ => (h, doc.lang, syntax::tokenize(&doc.text, doc.lang)),
        };
        let find_bg = pal(dark).accent.gamma_multiply(0.20);
        let cur_bg = pal(dark).accent.gamma_multiply(0.38);
        let mkey = h ^ hash_str(&format!("{find_open}{query}{opts:?}{:?}{dark}", doc.marks)).rotate_left(13);
        let cached = match doc.match_cache.take() {
            Some(c) if c.0 == mkey => c,
            _ => {
                let mut v: Vec<(usize, usize, Color32)> = Vec::new();
                if find_open {
                    v.extend(crate::search::find_all(&doc.text, &query, opts).into_iter().map(|(a, b)| (a, b, find_bg)));
                }
                for (style, q, word, case, rx) in &doc.marks {
                    let o = crate::search::Opts { match_case: *case, whole_word: *word, regex: *rx, extended: false, dotall: false };
                    v.extend(crate::search::find_all(&doc.text, q, o).into_iter().map(|(a, b)| (a, b, mark_color(*style, dark))));
                }
                (mkey, v)
            }
        };
        let current = if doc.has_selection() {
            let (a, b) = doc.sel();
            Some((crate::doc::byte_of_char(&doc.text, a), crate::doc::byte_of_char(&doc.text, b)))
        } else {
            None
        };
        let mut cands: Vec<(usize, usize, Color32, u8)> = Vec::new();
        if primary {
            let bc = crate::doc::byte_of_char(&doc.text, doc.cursor.0);
            if let Some((o, c)) = crate::tools::matching_bracket(&doc.text, bc) {
                let bb = pal(dark).accent.gamma_multiply(0.26);
                cands.push((o, o + 1, bb, 0));
                cands.push((c, c + 1, bb, 0));
            }
        }
        for &(a, b, c) in &cached.1 {
            let is_find = c == find_bg;
            let col = if is_find && current == Some((a, b)) { cur_bg } else { c };
            cands.push((a, b, col, if is_find { 1 } else { 2 }));
        }
        let highlights = resolve_highlights(cands);

        // Change history margin.
        let changed_lines: Vec<usize> = if s.change_margin && doc.base_text.is_some() {
            match doc.change_cache.take() {
                Some(c) if c.0 == h => c.1,
                _ => crate::app2::changed_lines(doc),
            }
        } else {
            Vec::new()
        };
        let saved_changes = doc.saved_changes.clone();

        let char_w = ctx.fonts_mut(|f| f.glyph_width(&font, '0'));
        let row_h = ctx.fonts_mut(|f| f.row_height(&font));
        let line_total = doc.line_count();
        let digits = line_total.to_string().len().max(3);
        let gutter_w = if s.line_numbers { digits as f32 * char_w + 34.0 } else { 10.0 };
        let avail = ui.available_size();
        let wrap = s.wrap;
        let text_w = (avail.x - gutter_w - 8.0).max(60.0);
        let rows = ((avail.y / row_h).floor() as usize).max(1);
        let cur_line = doc.line_col(doc.cursor.0).0 - 1;
        let eol_label = doc.eol.short();
        let bookmarks = doc.bookmarks.clone();
        let read_only = doc.read_only;
        let scroll_to = if primary { doc.scroll_to.take() } else { None };
        let old_len = doc.text.len();
        let old_lines = doc.last_lines;
        let hl_ref = &hl.2;
        let hi_ref = &highlights;
        let mut gutter_click: Option<f32> = None;
        let mut clicked_line: Option<usize> = None;
        let mut new_cursor = doc.cursor;
        let mut changed = false;

        let area = if wrap { ScrollArea::vertical() } else { ScrollArea::both() };
        let so = area.id_salt(("scroll", doc.id, view)).auto_shrink([false, false]).show(ui, |ui| {
            ui.horizontal_top(|ui| {
                ui.spacing_mut().item_spacing.x = 0.0;
                let (grect, _) = ui.allocate_exact_size(egui::vec2(gutter_w, 0.0), Sense::hover());
                let mut layouter = |ui: &Ui, text: &dyn TextBuffer, wrap_w: f32| {
                    let job = build_job(text.as_str(), hl_ref, hi_ref, &font, theme, if wrap { wrap_w } else { f32::INFINITY });
                    ui.fonts_mut(|f| f.layout_job(job))
                };
                let out = TextEdit::multiline(&mut doc.text)
                    .id(id)
                    .font(font.clone())
                    .frame(egui::Frame::NONE)
                    .margin(Margin::symmetric(4, 0))
                    .desired_width(text_w)
                    .desired_rows(rows)
                    .lock_focus(true)
                    .interactive(!read_only)
                    .layouter(&mut layouter)
                    .show(ui);
                changed = out.response.changed();
                if let Some(r) = out.state.cursor.char_range() {
                    if primary || out.response.has_focus() {
                        new_cursor = (usize::from(r.primary.index), usize::from(r.secondary.index));
                    }
                }
                let galley = out.galley.clone();
                let gpos = out.galley_pos;
                let clip = ui.clip_rect();
                let painter = ui.painter().clone();
                let gx = grect.left();
                let gbg = Rect::from_min_max(Pos2::new(gx, clip.top()), Pos2::new(gx + gutter_w, clip.bottom()));
                let weak = pal(dark).muted;
                painter.rect_filled(gbg, 0.0, pal(dark).panel);
                let gresp = ui.interact(gbg, id.with("gutter"), Sense::click());
                if gresp.clicked() {
                    gutter_click = gresp.interact_pointer_pos().map(|p| p.y);
                }
                let accent = pal(dark).accent;
                let mut line = 0usize;
                let mut first = true;
                let nrows = galley.rows.len();
                for (ri, pr) in galley.rows.iter().enumerate() {
                    let y = gpos.y + pr.pos.y;
                    let h = pr.size.y;
                    let visible = y + h >= clip.top() && y <= clip.bottom();
                    if visible {
                        if s.highlight_line && line == cur_line && primary {
                            let r = Rect::from_min_max(Pos2::new(gx + gutter_w, y), Pos2::new(clip.right().max(gx + gutter_w + text_w), y + h));
                            painter.rect_filled(r, 0.0, accent.gamma_multiply(0.075));
                        }
                        if first {
                            if s.line_numbers {
                                let c = if line == cur_line { accent } else { weak };
                                painter.text(Pos2::new(gx + gutter_w - 12.0, y + h * 0.5), egui::Align2::RIGHT_CENTER, (line + 1).to_string(), FontId::proportional(11.), c);
                            }
                            if bookmarks.contains(&line) {
                                painter.circle_filled(Pos2::new(gx + 9.0, y + h / 2.0), 4.0, accent);
                            }
                            if changed_lines.binary_search(&line).is_ok() {
                                painter.rect_filled(Rect::from_min_size(Pos2::new(gx + gutter_w - 5.0, y), egui::vec2(3.0, h)), 0.0, Color32::from_rgb(0xff, 0x90, 0x20));
                            } else if saved_changes.contains(&line) {
                                painter.rect_filled(Rect::from_min_size(Pos2::new(gx + gutter_w - 5.0, y), egui::vec2(3.0, h)), 0.0, Color32::from_rgb(0x40, 0xc0, 0x50));
                            }
                            if s.indent_guides {
                                let mut spaces = 0usize;
                                for g in pr.glyphs.iter() {
                                    match g.chr {
                                        ' ' => spaces += 1,
                                        '\t' => spaces += s.tab_size,
                                        _ => break,
                                    }
                                }
                                let step = s.tab_size.max(1);
                                let mut col = step;
                                while col <= spaces {
                                    let x = gpos.x + pr.pos.x + (col - step) as f32 * char_w;
                                    painter.line_segment([Pos2::new(x + 1.0, y), Pos2::new(x + 1.0, y + h)], Stroke::new(1.0, if dark { Color32::from_white_alpha(22) } else { Color32::from_black_alpha(28) }));
                                    col += step;
                                }
                            }
                        }
                        if s.whitespace {
                            for g in pr.glyphs.iter() {
                                let (txt, dx) = match g.chr {
                                    ' ' => ("\u{00B7}", g.advance_width * 0.25),
                                    '\t' => ("\u{2192}", 0.0),
                                    _ => continue,
                                };
                                painter.text(Pos2::new(gpos.x + pr.pos.x + g.pos.x + dx, y), egui::Align2::LEFT_TOP, txt, font.clone(), weak);
                            }
                        }
                        if s.eol_marks && pr.ends_with_newline {
                            let end_x = gpos.x + pr.pos.x + pr.size.x;
                            painter.text(Pos2::new(end_x + 2.0, y + 2.0), egui::Align2::LEFT_TOP, eol_label, FontId::proportional((font.size * 0.62).max(7.0)), accent);
                        }
                        if s.wrap_symbol && !pr.ends_with_newline && ri + 1 < nrows {
                            let end_x = gpos.x + pr.pos.x + pr.size.x;
                            painter.text(Pos2::new(end_x + 2.0, y), egui::Align2::LEFT_TOP, "\u{21B5}", font.clone(), accent);
                        }
                    }
                    first = pr.ends_with_newline;
                    if pr.ends_with_newline {
                        line += 1;
                    }
                }
                if let Some(py) = gutter_click {
                    let mut line = 0usize;
                    let mut first = true;
                    for pr in galley.rows.iter() {
                        let y = gpos.y + pr.pos.y;
                        if first && py >= y && py < y + pr.size.y {
                            clicked_line = Some(line);
                            break;
                        }
                        first = pr.ends_with_newline;
                        if pr.ends_with_newline {
                            line += 1;
                        }
                    }
                }
                if let Some(c) = scroll_to {
                    let r = galley.pos_from_cursor(CCursor::new(c)).translate(gpos.to_vec2());
                    ui.scroll_to_rect(r.expand2(egui::vec2(0.0, row_h * 2.0)), Some(Align::Center));
                }
            });
        });
        if primary {
            self.ex.scroll = (so.state.offset().y, so.content_size.y, so.inner_rect.height());
        }
        if let Some(rec) = self.ex.rec.as_mut() {
            rec.extend(rec_steps);
        }

        let doc = &mut self.docs[idx];
        doc.hl_cache = Some(hl);
        doc.match_cache = Some(cached);
        if s.change_margin {
            doc.change_cache = Some((h, changed_lines));
        }
        if primary {
            doc.cursor = new_cursor;
        }
        if changed {
            doc.modified = true;
            let n = doc.line_count();
            if n != old_lines && old_lines > 0 {
                let cl = doc.line_col(new_cursor.0).0 - 1;
                shift_lines(doc, cl, n as isize - old_lines as isize);
            }
            if s.auto_close && primary && doc.text.len() == old_len + 1 && new_cursor.0 == new_cursor.1 {
                let c = new_cursor.0;
                let prev = doc.text.chars().nth(c.wrapping_sub(1));
                let next = doc.text.chars().nth(c);
                let closer = match prev {
                    Some('(') => Some(')'),
                    Some('[') => Some(']'),
                    Some('{') => Some('}'),
                    Some('"') => Some('"'),
                    Some('\'') => Some('\''),
                    Some('`') => Some('`'),
                    _ => None,
                };
                if let Some(cl) = closer {
                    let word_before = c >= 2 && doc.text.chars().nth(c - 2).map_or(false, |p| p.is_alphanumeric());
                    let is_quote = matches!(prev, Some('\'') | Some('"') | Some('`'));
                    if next.map_or(true, |n| !n.is_alphanumeric()) && !(is_quote && word_before) {
                        let bi = crate::doc::byte_of_char(&doc.text, c);
                        doc.text.insert(bi, cl);
                        doc.pending_sel = Some((c, c));
                        doc.cursor = (c, c);
                    }
                }
            }
        }
        doc.last_lines = doc.line_count();
        if let Some(line) = clicked_line {
            if !doc.bookmarks.remove(&line) {
                doc.bookmarks.insert(line);
            }
        }
    }

    pub fn dialogs(&mut self, ctx: &egui::Context, cmds: &mut Vec<Cmd>) {
        // Find / replace
        if self.find.open {
            let mut open = true;
            egui::Window::new("Find").open(&mut open).collapsible(false).resizable(false).default_pos([260.0, 120.0]).show(ctx, |ui| {
                ui.horizontal(|ui| {
                    ui.selectable_value(&mut self.find.tab, FindTab::Find, "Find");
                    ui.selectable_value(&mut self.find.tab, FindTab::Replace, "Replace");
                    ui.selectable_value(&mut self.find.tab, FindTab::InDocs, "Find in Open Documents");
                    ui.selectable_value(&mut self.find.tab, FindTab::Mark, "Mark");
                });
                ui.separator();
                egui::Grid::new("find_grid").num_columns(2).spacing([8.0, 6.0]).show(ui, |ui| {
                    ui.label("Find what :");
                    let r = ui.add(TextEdit::singleline(&mut self.find.query).id(Id::new("find_query")).desired_width(280.0));
                    if self.find.focus {
                        r.request_focus();
                        self.find.focus = false;
                    }
                    if r.lost_focus() && ctx.input(|i| i.key_pressed(Key::Enter)) {
                        let shift = ctx.input(|i| i.modifiers.shift);
                        match self.find.tab {
                            FindTab::InDocs => cmds.push(Cmd::ShowResults),
                            _ => self.find_step(shift == self.find.backward),
                        }
                        r.request_focus();
                    }
                    ui.end_row();
                    if self.find.tab == FindTab::Replace {
                        ui.label("Replace with :");
                        ui.add(TextEdit::singleline(&mut self.find.replace).desired_width(280.0));
                        ui.end_row();
                    }
                });
                ui.horizontal(|ui| {
                    ui.checkbox(&mut self.find.whole_word, "Match whole word only");
                    ui.checkbox(&mut self.find.match_case, "Match case");
                });
                ui.horizontal(|ui| {
                    ui.checkbox(&mut self.find.wrap, "Wrap around");
                    ui.checkbox(&mut self.find.backward, "Backward direction");
                });
                let was_sel = self.find.in_selection;
                ui.horizontal(|ui| {
                    ui.label("Search Mode:");
                    let mut mode = if self.find.regex { 2 } else if self.find.extended { 1 } else { 0 };
                    ui.radio_value(&mut mode, 0, "Normal");
                    ui.radio_value(&mut mode, 1, "Extended (\\n, \\r, \\t, \\0, \\x...)");
                    ui.radio_value(&mut mode, 2, "Regular expression");
                    self.find.regex = mode == 2;
                    self.find.extended = mode == 1;
                });
                ui.horizontal(|ui| {
                    ui.add_enabled(self.find.regex, egui::Checkbox::new(&mut self.find.dotall, ". matches newline"));
                    ui.checkbox(&mut self.find.in_selection, "In selection");
                });
                if self.find.in_selection && !was_sel {
                    let d = &self.docs[self.active];
                    let (a, b) = d.sel();
                    self.ex.range_lock = if a != b { Some((crate::doc::byte_of_char(&d.text, a), crate::doc::byte_of_char(&d.text, b))) } else { None };
                    if self.ex.range_lock.is_none() {
                        self.find.in_selection = false;
                    }
                }
                ui.separator();
                ui.horizontal_wrapped(|ui| match self.find.tab {
                    FindTab::Find => {
                        if ui.button("Find Next").clicked() {
                            self.find_step(!self.find.backward);
                        }
                        if ui.button("Find Previous").clicked() {
                            self.find_step(self.find.backward);
                        }
                        if ui.button("Count").clicked() {
                            self.count_matches();
                        }
                        if ui.button("Find All in Current Document").clicked() {
                            self.find_all(false);
                        }
                        if ui.button("Mark All").clicked() {
                            self.mark_all();
                        }
                    }
                    FindTab::Replace => {
                        if ui.button("Find Next").clicked() {
                            self.find_step(true);
                        }
                        if ui.button("Replace").clicked() {
                            self.replace_current();
                        }
                        if ui.button("Replace All").clicked() {
                            self.replace_all(false);
                        }
                        if ui.button("Replace All in All Opened Documents").clicked() {
                            self.replace_all(true);
                        }
                    }
                    FindTab::Mark => {
                        ui.checkbox(&mut self.find.bookmark_line, "Bookmark line");
                        if ui.button("Mark All").clicked() {
                            if self.find.bookmark_line {
                                self.mark_all();
                            } else if !self.find.query.is_empty() {
                                let (q, w, c, r) = (self.find.query.clone(), self.find.whole_word, self.find.match_case, self.find.regex);
                                self.docs[self.active].marks.push((5, q, w, c, r));
                            }
                        }
                        if ui.button("Clear all marks").clicked() {
                            self.docs[self.active].marks.clear();
                            self.docs[self.active].bookmarks.clear();
                        }
                    }
                    FindTab::InDocs => {
                        if ui.button("Find All in All Opened Documents").clicked() {
                            self.find_all(true);
                        }
                        if ui.button("Find All in Current Document").clicked() {
                            self.find_all(false);
                        }
                        if ui.button("Replace All in All Opened Documents").clicked() {
                            self.replace_all(true);
                        }
                    }
                });
                if !self.find.status.is_empty() {
                    ui.label(RichText::new(&self.find.status).color(pal(self.settings.dark).accent));
                }
            });
            if !open {
                self.find.open = false;
            }
        }

        // Go to line
        if self.goto.open {
            let mut open = true;
            let mut go = false;
            egui::Window::new("Go To...").open(&mut open).collapsible(false).resizable(false).anchor(egui::Align2::CENTER_CENTER, [0.0, -80.0]).show(ctx, |ui| {
                ui.horizontal(|ui| {
                    ui.radio_value(&mut self.goto.by_offset, false, "Line");
                    ui.radio_value(&mut self.goto.by_offset, true, "Offset");
                });
                let (ln, _) = {
                    let d = &self.docs[self.active];
                    (d.line_count(), d.char_count())
                };
                let d = &self.docs[self.active];
                let hint = if self.goto.by_offset { format!("You are here: {}   (length {})", d.cursor.0, d.char_count()) } else { format!("You are here: {}   (last line {})", d.line_col(d.cursor.0).0, ln) };
                ui.label(hint);
                let r = ui.add(TextEdit::singleline(&mut self.goto.input).desired_width(180.0));
                if self.goto.focus {
                    r.request_focus();
                    self.goto.focus = false;
                }
                if r.lost_focus() && ui.input(|i| i.key_pressed(Key::Enter)) {
                    go = true;
                }
                if ui.button("Go").clicked() {
                    go = true;
                }
            });
            if go {
                self.goto_line_now();
                self.focus_editor = true;
            }
            if !open {
                self.goto.open = false;
            }
        }

        // Unsaved changes
        if let Some(id) = self.confirm_close {
            let title = self.docs.iter().find(|d| d.id == id).map(|d| d.title.clone()).unwrap_or_default();
            let mut decision: Option<u8> = None;
            egui::Window::new("Save").collapsible(false).resizable(false).anchor(egui::Align2::CENTER_CENTER, [0.0, 0.0]).show(ctx, |ui| {
                ui.label(format!("Save file \"{title}\" ?"));
                ui.horizontal(|ui| {
                    if ui.button("Yes").clicked() {
                        decision = Some(0);
                    }
                    if ui.button("No").clicked() {
                        decision = Some(1);
                    }
                    if ui.button("Cancel").clicked() {
                        decision = Some(2);
                    }
                });
            });
            if let Some(dec) = decision {
                self.confirm_close = None;
                if let Some(i) = self.docs.iter().position(|d| d.id == id) {
                    match dec {
                        0 => {
                            if self.save_doc(i, false) {
                                self.remove_doc(i);
                            } else {
                                self.close_queue.clear();
                            }
                        }
                        1 => self.remove_doc(i),
                        _ => self.close_queue.clear(),
                    }
                }
            }
        }

        if self.show_prefs {
            let mut open = true;
            egui::Window::new("Preferences").open(&mut open).collapsible(false).resizable(false).show(ctx, |ui| {
                ui.horizontal(|ui| {
                    ui.label("Theme:");
                    let cur = self.settings.theme;
                    egui::ComboBox::from_id_salt("prefs_theme").selected_text(syntax::THEMES[cur.min(syntax::THEMES.len() - 1)].name).show_ui(ui, |ui| {
                        for (i, t) in syntax::THEMES.iter().enumerate() {
                            if ui.selectable_label(cur == i, t.name).clicked() {
                                cmds.push(Cmd::Theme(i));
                            }
                        }
                    });
                });
                ui.checkbox(&mut self.settings.indent_guides, "Show indent guides");
                ui.checkbox(&mut self.settings.wrap_symbol, "Show wrap symbol");
                ui.checkbox(&mut self.settings.auto_close, "Auto-close brackets and quotes");
                ui.checkbox(&mut self.settings.change_margin, "Show change history margin");
                ui.horizontal(|ui| {
                    ui.label("Date format:");
                    ui.add(TextEdit::singleline(&mut self.settings.date_format).desired_width(160.0));
                });
                ui.horizontal(|ui| {
                    ui.label("Search engine URL:");
                    ui.add(TextEdit::singleline(&mut self.settings.search_engine).desired_width(260.0));
                });
                ui.checkbox(&mut self.settings.wrap, "Word wrap");
                ui.checkbox(&mut self.settings.line_numbers, "Show line numbers");
                ui.checkbox(&mut self.settings.highlight_line, "Highlight current line");
                ui.checkbox(&mut self.settings.auto_indent, "Auto-indent");
                ui.checkbox(&mut self.settings.use_spaces, "Replace tab by space");
                ui.horizontal(|ui| {
                    ui.label("Tab size:");
                    ui.add(egui::Slider::new(&mut self.settings.tab_size, 1..=12));
                });
                ui.horizontal(|ui| {
                    ui.label("Font size:");
                    ui.add(egui::Slider::new(&mut self.settings.font_size, 8.0..=48.0).suffix(" px"));
                });
                ui.checkbox(&mut self.settings.show_toolbar, "Show File ribbon");
                ui.checkbox(&mut self.settings.show_tabs, "Show tab bar");
                ui.checkbox(&mut self.settings.show_status, "Show status bar");
            });
            if !open {
                self.show_prefs = false;
            }
        }

        if self.show_summary {
            let mut open = true;
            let d = &self.docs[self.active];
            let words = d.text.split_whitespace().count();
            let bytes = d.to_bytes().len();
            let (a, b) = d.sel();
            let info = vec![
                ("Full file path", d.path.as_ref().map(|p| p.to_string_lossy().into_owned()).unwrap_or_else(|| d.title.clone())),
                ("File length", format!("{bytes} bytes")),
                ("Characters (without line endings)", d.text.chars().filter(|c| *c != '\n').count().to_string()),
                ("Words", words.to_string()),
                ("Lines", d.line_count().to_string()),
                ("Current selection", format!("{} characters", b - a)),
                ("Encoding", d.encoding.label().to_owned()),
                ("Line endings", d.eol.label().to_owned()),
                ("Language", d.lang.name().to_owned()),
            ];
            egui::Window::new("Summary").open(&mut open).collapsible(false).resizable(false).show(ctx, |ui| {
                egui::Grid::new("sum").num_columns(2).spacing([16.0, 4.0]).show(ui, |ui| {
                    for (k, v) in info {
                        ui.label(k);
                        ui.label(v);
                        ui.end_row();
                    }
                });
            });
            if !open {
                self.show_summary = false;
            }
        }

        if self.show_about {
            let mut open = true;
            egui::Window::new("About Notepad Clone").open(&mut open).collapsible(false).resizable(false).show(ctx, |ui| {
                ui.heading("Notepad Clone");
                ui.label("A tabbed text and source code editor,");
                ui.label("inspired by Notepad++. Runs on the desktop and in the browser.");
            });
            if !open {
                self.show_about = false;
            }
        }
    }

    pub fn results_panel(&mut self, ui: &mut Ui) {
        let mut jump = None;
        let mut close = false;
        let mut clear = false;
        ui.horizontal(|ui| {
            ui.strong(&self.find.results_title);
            ui.with_layout(egui::Layout::right_to_left(Align::Center), |ui| {
                if ui.small_button("\u{00D7}").clicked() {
                    close = true;
                }
                if ui.small_button("Clear").clicked() {
                    clear = true;
                }
            });
        });
        ui.separator();
        ScrollArea::vertical().auto_shrink([false, false]).show(ui, |ui| {
            let mut last_title = String::new();
            for (i, h) in self.find.results.iter().enumerate() {
                if h.title != last_title {
                    ui.label(RichText::new(&h.title).strong());
                    last_title = h.title.clone();
                }
                let r = ui.add(egui::Label::new(RichText::new(format!("   Line {}:  {}", h.line + 1, h.text)).monospace()).sense(Sense::click()));
                if r.double_clicked() || r.clicked() {
                    jump = Some(i);
                }
            }
        });
        if let Some(i) = jump {
            self.goto_hit(i);
        }
        if clear {
            self.find.results.clear();
            self.find.results_title.clear();
        }
        if close {
            self.find.results_open = false;
        }
    }
}

#[allow(dead_code)]
fn _unused(_: Lang) {}
