//! A Notepad++-style tabbed text editor that runs on the desktop and in the browser.

mod app;
mod app2;
mod panels;
mod tools;
mod doc;
mod search;
mod syntax;
mod text_ops;
mod icons;
mod ui;
mod ribbon;
#[cfg(target_arch = "wasm32")]
mod web;

pub use app::NotepadApp;

use std::sync::atomic::{AtomicI8, Ordering};
use std::sync::OnceLock;

/// The hosting page's light/dark mode: -1 not told yet, 0 light, 1 dark.
pub(crate) static PARENT_DARK: AtomicI8 = AtomicI8::new(-1);
static PARENT_SEEN: AtomicI8 = AtomicI8::new(-1);
pub(crate) static CTX: OnceLock<eframe::egui::Context> = OnceLock::new();

/// Called by the hosting page whenever its light/dark mode is known or changes.
pub fn set_parent_dark(dark: bool) {
    PARENT_DARK.store(dark as i8, Ordering::SeqCst);
    if let Some(ctx) = CTX.get() {
        ctx.request_repaint();
    }
}


use eframe::egui;

impl eframe::App for NotepadApp {
    fn ui(&mut self, ui: &mut egui::Ui, _frame: &mut eframe::Frame) {
        let ctx = ui.ctx().clone();
        #[cfg(target_arch="wasm32")]
        if PREFS_CHANGED.swap(false,Ordering::SeqCst) {
            if let Some(v)=app::web_settings(){
                ui::set_accent(v["accent"].as_str().unwrap_or("amber"));
                self.applied_theme = None;
                if let Some(n)=v["noteTab"].as_u64(){self.settings.tab_size=n.clamp(1,16) as usize;}
                if let Some(n)=v["noteFont"].as_u64(){self.settings.font_size=n.clamp(10,32) as f32;}
                if let Some(b)=v["noteSpaces"].as_bool(){self.settings.use_spaces=b;}
                if let Some(b)=v["noteIndent"].as_bool(){self.settings.auto_indent=b;}
                if let Some(b)=v["noteWrap"].as_bool(){self.settings.wrap=b;}
            }
        }
        // Follow the hosting page's light/dark mode while one of the two built-in themes is in use.
        let parent = PARENT_DARK.load(Ordering::SeqCst);
        if parent >= 0 && parent != PARENT_SEEN.swap(parent, Ordering::SeqCst) && self.settings.theme < 2 {
            self.settings.theme = if parent == 1 { 0 } else { 1 };
            self.settings.dark = parent == 1;
        }
        if self.applied_theme != Some(self.settings.theme) {
            ui::apply_visuals(&ctx, self.settings.theme);
            self.applied_theme = Some(self.settings.theme);
        }

        // Files that arrived from the browser's file picker.
        let incoming: Vec<app::Incoming> = std::mem::take(&mut *self.inbox.lock().unwrap());
        for f in incoming {
            self.open_bytes(f.name, None, &f.bytes);
        }
        // Files dropped onto the window.
        let dropped = ctx.input(|i| i.raw.dropped_files.clone());
        for f in dropped {
            #[cfg(not(target_arch = "wasm32"))]
            self.open_path(f.path().to_path_buf());
            #[cfg(target_arch = "wasm32")]
            {
                let inbox = self.inbox.clone();
                let ctx2 = ctx.clone();
                wasm_bindgen_futures::spawn_local(async move {
                    if let Ok(bytes) = f.bytes_async().await {
                        let name = f.path().file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default();
                        inbox.lock().unwrap().push(app::Incoming { name, bytes });
                        ctx2.request_repaint();
                    }
                });
            }
        }

        self.drive_screenshot(&ctx);

        let mut cmds = self.handle_shortcuts(&ctx);
        let chrome = !self.distraction;

        if chrome {
            let palette = ui::pal(self.settings.dark);
            egui::Panel::top("quick").show_separator_line(false).frame(egui::Frame::new().fill(palette.panel).inner_margin(egui::Margin::symmetric(12, 5))).show(ui, |ui| self.quick_access(ui, &mut cmds));
            egui::Panel::top("menu").show_separator_line(false).frame(egui::Frame::new().fill(palette.panel).inner_margin(egui::Margin::symmetric(8, 5))).show(ui, |ui| self.menu_bar(ui, &mut cmds));
            if self.settings.show_toolbar {
                egui::Panel::top("toolbar").show_separator_line(false).frame(egui::Frame::new().fill(palette.panel).inner_margin(egui::Margin::symmetric(10, 4))).show(ui, |ui| self.toolbar(ui, &mut cmds));
            }
            if self.settings.show_tabs {
                egui::Panel::top("tabs").show_separator_line(false).frame(egui::Frame::new().fill(palette.panel).inner_margin(egui::Margin::symmetric(12, 2))).show(ui, |ui| self.tab_bar(ui, &mut cmds));
            }
            if self.settings.show_status {
                egui::Panel::bottom("status").frame(egui::Frame::new().fill(palette.surface).inner_margin(egui::Margin::symmetric(12, 3))).show(ui, |ui| self.status_bar(ui, &mut cmds));
            }
        }
        if self.ex.inc.open && chrome {
            egui::Panel::bottom("inc").show(ui, |ui| self.inc_bar(ui));
        }
        if self.find.results_open && chrome {
            egui::Panel::bottom("results").resizable(true).default_size(150.0).show(ui, |ui| self.results_panel(ui));
        }
        if chrome && self.settings.show_workspace {
            egui::Panel::left("workspace").resizable(true).default_size(200.0).show(ui, |ui| self.workspace_panel(ui));
        }
        if chrome && self.settings.show_doc_map {
            egui::Panel::right("docmap").resizable(false).exact_size(90.0).show(ui, |ui| self.docmap_panel(ui));
        }
        if chrome && (self.settings.show_func_list || self.settings.show_doc_list || self.settings.show_clip || self.settings.show_char) {
            egui::Panel::right("sidebar").resizable(true).default_size(220.0).show(ui, |ui| self.side_panel(ui, &mut cmds));
        }
        if self.ex.view2.is_some() {
            egui::Panel::right("view2").resizable(true).default_size(ui.available_width() / 2.0).show(ui, |ui| self.view2_ui(ui));
        }
        let bg = syntax::THEMES[self.settings.theme.min(syntax::THEMES.len() - 1)].bg;
        let active = self.active;
        egui::CentralPanel::default().frame(egui::Frame::new().fill(bg)).show(ui, |ui| {
            ui.set_min_size(ui.available_size());
            self.editor_ui(ui, active, 0);
        });

        self.dialogs(&ctx, &mut cmds);
        self.more_dialogs(&ctx, &mut cmds);
        self.poll_monitor(&ctx);
        for c in cmds {
            self.run(&ctx, c);
        }
        self.pump_closes();

        let d = &self.docs[self.active];
        let title = format!("{}{} - Notepad", if d.modified { "*" } else { "" }, d.path.as_ref().map(|p| p.to_string_lossy().into_owned()).unwrap_or_else(|| d.title.clone()));
        if title != self.last_title {
            ctx.send_viewport_cmd(egui::ViewportCommand::Title(title.clone()));
            self.last_title = title;
        }
    }

    fn save(&mut self, storage: &mut dyn eframe::Storage) {
        if self.shot.is_some() {
            return;
        }
        if let Ok(s) = serde_json::to_string(&self.settings) {
            storage.set_string("settings", s);
        }
        if !app::restore_session(){return;}
        if let Ok(s) = serde_json::to_string(&self.docs) {
            storage.set_string("docs", s);
        }
        if let Ok(s) = serde_json::to_string(&(self.active, self.next_id, self.next_new)) {
            storage.set_string("session", s);
        }
    }
}

impl NotepadApp {
    /// `--screenshot` support: keep drawing, then save the window picture after about 120 frames.
    fn drive_screenshot(&mut self, ctx: &egui::Context) {
        let Some(shot) = self.shot.as_mut() else { return };
        ctx.request_repaint();
        shot.frame += 1;
        #[cfg(not(target_arch = "wasm32"))]
        {
            if shot.frame >= 120 && !shot.requested {
                shot.requested = true;
                let path = shot.path.clone();
                let done = shot.done.clone();
                ctx.request_screenshot(move |img| {
                    let [w, h] = img.size();
                    let mut raw = Vec::with_capacity(w * h * 4);
                    for p in img.pixels().iter() {
                        raw.extend_from_slice(&p.to_array());
                    }
                    if let Some(parent) = std::path::Path::new(&path).parent() {
                        let _ = std::fs::create_dir_all(parent);
                    }
                    if let Some(buf) = image::RgbaImage::from_raw(w as u32, h as u32, raw) {
                        let _ = buf.save(&path);
                    }
                    done.store(true, std::sync::atomic::Ordering::SeqCst);
                });
            }
            if shot.done.load(std::sync::atomic::Ordering::SeqCst) || shot.frame > 900 {
                ctx.send_viewport_cmd(egui::ViewportCommand::Close);
            }
        }
    }
}

#[cfg(target_arch = "wasm32")]
static PREFS_CHANGED: std::sync::atomic::AtomicBool=std::sync::atomic::AtomicBool::new(true);

#[cfg(target_arch="wasm32")]
mod wasm_entry {
    use super::*;
    use wasm_bindgen::prelude::*;

    #[wasm_bindgen]
    pub fn refresh_preferences(){
        PREFS_CHANGED.store(true,Ordering::SeqCst);
        if let Some(ctx)=CTX.get(){ctx.request_repaint();}
    }

    #[wasm_bindgen]
    pub fn set_dark(dark: bool) {
        crate::set_parent_dark(dark);
    }

    #[wasm_bindgen]
    pub async fn start(canvas: eframe::web_sys::HtmlCanvasElement) -> Result<(), JsValue> {
        let runner = eframe::WebRunner::new();
        runner
            .start(canvas, eframe::WebOptions::default(), Box::new(|cc| Ok(Box::new(NotepadApp::new(cc, None, Vec::new())))))
            .await
    }
}
