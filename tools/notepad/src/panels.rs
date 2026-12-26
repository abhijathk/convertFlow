//! Side panels (function list, document list, document map, workspace, clipboard, characters) and extra dialogs.

use crate::app::*;
use crate::app2::MacroStep;
use crate::doc::hash_str;
use crate::syntax::{Kind, THEMES};
use crate::tools;
use eframe::egui::{self, Align, Color32, Id, Key, Pos2, Rect, RichText, ScrollArea, Sense, TextEdit, Ui};

impl NotepadApp {
    /// Right-hand panel that stacks every enabled tool panel.
    pub fn side_panel(&mut self, ui: &mut Ui, cmds: &mut Vec<Cmd>) {
        let s = self.settings.clone();
        ScrollArea::vertical().auto_shrink([false, false]).show(ui, |ui| {
            if s.show_func_list {
                ui.horizontal(|ui| {
                    ui.strong("Function List");
                    ui.with_layout(egui::Layout::right_to_left(Align::Center), |ui| {
                        if ui.small_button("\u{00D7}").clicked() {
                            cmds.push(Cmd::ToggleFuncList);
                        }
                        ui.checkbox(&mut self.ex.func_sorted, "A-Z");
                    });
                });
                ui.add(TextEdit::singleline(&mut self.ex.func_filter).hint_text("Search...").desired_width(f32::INFINITY));
                let (id, lang, h) = {
                    let d = &self.docs[self.active];
                    (d.id, d.lang, hash_str(&d.text))
                };
                let _ = id;
                let key = h ^ (lang as u64);
                let stale = self.ex.func_cache.as_ref().map_or(true, |c| c.0 != key);
                if stale {
                    let d = &self.docs[self.active];
                    self.ex.func_cache = Some((key, lang, tools::functions(&d.text, lang)));
                }
                let mut list: Vec<(usize, String)> = self.ex.func_cache.as_ref().map(|c| c.2.clone()).unwrap_or_default();
                let f = self.ex.func_filter.to_lowercase();
                list.retain(|(_, n)| f.is_empty() || n.to_lowercase().contains(&f));
                if self.ex.func_sorted {
                    list.sort_by_key(|(_, n)| n.to_lowercase());
                }
                if list.is_empty() {
                    ui.weak("(nothing found for this language)");
                }
                for (line, name) in list {
                    if ui.add(egui::Label::new(RichText::new(&name).monospace()).sense(Sense::click())).on_hover_text(format!("Line {}", line + 1)).clicked() {
                        let d = &mut self.docs[self.active];
                        let c = crate::text_ops::line_range_chars(d, line).0;
                        d.pending_sel = Some((c, c));
                        d.cursor = (c, c);
                        d.scroll_to = Some(c);
                    }
                }
                ui.separator();
            }
            if s.show_doc_list {
                ui.horizontal(|ui| {
                    ui.strong("Document List");
                    ui.with_layout(egui::Layout::right_to_left(Align::Center), |ui| {
                        if ui.small_button("\u{00D7}").clicked() {
                            cmds.push(Cmd::ToggleDocList);
                        }
                        egui::ComboBox::from_id_salt("doclist_sort").selected_text("Sort").show_ui(ui, |ui| {
                            for (i, l) in ["Tab order", "Name A to Z", "Name Z to A", "Path A to Z", "Type A to Z", "Content length", "Modified first"].iter().enumerate() {
                                ui.selectable_value(&mut self.ex.doclist_sort, i as u8, *l);
                            }
                        });
                    });
                });
                let mut order: Vec<usize> = (0..self.docs.len()).collect();
                match self.ex.doclist_sort {
                    1 => order.sort_by_key(|&i| self.docs[i].title.to_lowercase()),
                    2 => order.sort_by_key(|&i| std::cmp::Reverse(self.docs[i].title.to_lowercase())),
                    3 => order.sort_by_key(|&i| self.docs[i].path.clone()),
                    4 => order.sort_by_key(|&i| self.docs[i].title.rsplit('.').next().unwrap_or("").to_lowercase()),
                    5 => order.sort_by_key(|&i| std::cmp::Reverse(self.docs[i].text.len())),
                    6 => order.sort_by_key(|&i| !self.docs[i].modified),
                    _ => {}
                }
                for i in order {
                    let d = &self.docs[i];
                    let label = format!("{}{}", d.title, if d.modified { " *" } else { "" });
                    if ui.selectable_label(i == self.active, label).clicked() {
                        cmds.push(Cmd::Activate(i));
                    }
                }
                ui.separator();
            }
            if s.show_clip {
                ui.horizontal(|ui| {
                    ui.strong("Clipboard History");
                    ui.with_layout(egui::Layout::right_to_left(Align::Center), |ui| {
                        if ui.small_button("\u{00D7}").clicked() {
                            cmds.push(Cmd::ToggleClip);
                        }
                        if ui.small_button("Clear").clicked() {
                            self.ex.clip_history.clear();
                        }
                    });
                });
                let mut paste: Option<String> = None;
                for c in self.ex.clip_history.iter() {
                    let one: String = c.chars().take(60).map(|ch| if ch == '\n' { '\u{21B5}' } else { ch }).collect();
                    if ui.add(egui::Label::new(RichText::new(one).monospace()).sense(Sense::click())).on_hover_text("Click to paste at the cursor").clicked() {
                        paste = Some(c.clone());
                    }
                }
                if let Some(p) = paste {
                    crate::text_ops::insert_text(&mut self.docs[self.active], &p);
                    self.focus_editor = true;
                }
                if self.ex.clip_history.is_empty() {
                    ui.weak("(copy or cut some text)");
                }
                ui.separator();
            }
            if s.show_char {
                ui.horizontal(|ui| {
                    ui.strong("Character Panel");
                    ui.with_layout(egui::Layout::right_to_left(Align::Center), |ui| {
                        if ui.small_button("\u{00D7}").clicked() {
                            cmds.push(Cmd::ToggleChar);
                        }
                    });
                });
                ui.horizontal(|ui| {
                    for (i, l) in ["0-127", "128-255", "256-511"].iter().enumerate() {
                        ui.selectable_value(&mut self.ex.char_page, i as u8, *l);
                    }
                });
                let start = [0u32, 128, 256][self.ex.char_page as usize];
                let mut insert: Option<char> = None;
                egui::Grid::new("charpanel").spacing([2.0, 2.0]).show(ui, |ui| {
                    for row in 0..(if self.ex.char_page == 2 { 16 } else { 8 }) {
                        for col in 0..16u32 {
                            let n = start + row * 16 + col;
                            if let Some(ch) = char::from_u32(n).filter(|c| !c.is_control()) {
                                if ui.add(egui::Button::new(RichText::new(ch.to_string()).monospace()).min_size(egui::vec2(16.0, 16.0)).small()).on_hover_text(format!("{n} (0x{n:X})")).clicked() {
                                    insert = Some(ch);
                                }
                            } else {
                                ui.label("");
                            }
                        }
                        ui.end_row();
                    }
                });
                if let Some(ch) = insert {
                    crate::text_ops::insert_text(&mut self.docs[self.active], &ch.to_string());
                    self.focus_editor = true;
                }
            }
        });
    }

    /// Thin overview of the whole document; click to jump.
    pub fn docmap_panel(&mut self, ui: &mut Ui) {
        let d = &self.docs[self.active];
        let theme = &THEMES[self.settings.theme.min(THEMES.len() - 1)];
        let (rect, resp) = ui.allocate_exact_size(ui.available_size(), Sense::click_and_drag());
        let painter = ui.painter_at(rect);
        painter.rect_filled(rect, 0.0, theme.bg);
        let lines: Vec<&str> = d.text.split('\n').collect();
        let per = 2.0f32;
        let total_h = lines.len() as f32 * per;
        let scale = if total_h > rect.height() { rect.height() / total_h } else { 1.0 };
        let toks = d.hl_cache.as_ref().map(|c| c.2.clone()).unwrap_or_default();
        let mut pos = 0usize;
        let mut ti = 0usize;
        for (i, l) in lines.iter().enumerate() {
            let y = rect.top() + i as f32 * per * scale;
            let lead = l.len() - l.trim_start().len();
            let w = (l.trim().chars().count() as f32).min(60.0) * 1.2;
            if w > 0.0 {
                while ti < toks.len() && toks[ti].end <= pos {
                    ti += 1;
                }
                let kind = if ti < toks.len() && toks[ti].start <= pos + lead { toks[ti].kind } else { Kind::Normal };
                let col = crate::syntax::color(kind, self.settings.theme).gamma_multiply(0.8);
                painter.rect_filled(Rect::from_min_size(Pos2::new(rect.left() + 3.0 + lead as f32 * 1.2, y), egui::vec2(w, (per * scale).max(1.0) - 0.4)), 0.0, col);
            }
            pos += l.len() + 1;
        }
        // Visible part of the document.
        let (off, content, view) = self.ex.scroll;
        if content > 1.0 {
            let top = rect.top() + rect.height().min(total_h) * (off / content);
            let h = (rect.height().min(total_h) * (view / content)).max(8.0);
            painter.rect_filled(Rect::from_min_size(Pos2::new(rect.left(), top), egui::vec2(rect.width(), h)), 0.0, Color32::from_rgba_unmultiplied(0x60, 0x90, 0xff, 40));
            painter.rect_stroke(Rect::from_min_size(Pos2::new(rect.left(), top), egui::vec2(rect.width(), h)), 0.0, egui::Stroke::new(1.0, Color32::from_rgb(0x60, 0x90, 0xff)), egui::StrokeKind::Inside);
        }
        if resp.clicked() || resp.dragged() {
            if let Some(p) = resp.interact_pointer_pos() {
                let line = (((p.y - rect.top()) / (per * scale)) as usize).min(lines.len() - 1);
                let d = &mut self.docs[self.active];
                let c = crate::text_ops::line_range_chars(d, line).0;
                d.scroll_to = Some(c);
            }
        }
    }

    pub fn workspace_panel(&mut self, ui: &mut Ui) {
        ui.horizontal(|ui| {
            ui.strong("Folder as Workspace");
            ui.with_layout(egui::Layout::right_to_left(Align::Center), |ui| {
                if ui.small_button("\u{00D7}").clicked() {
                    self.settings.show_workspace = false;
                }
                if ui.small_button("+").on_hover_text("Add folder").clicked() {
                    self.run(&ui.ctx().clone(), Cmd::OpenWorkspace);
                }
            });
        });
        ui.separator();
        let roots = self.settings.workspace.clone();
        let mut open: Option<std::path::PathBuf> = None;
        let mut remove: Option<usize> = None;
        ScrollArea::both().auto_shrink([false, false]).show(ui, |ui| {
            for (i, r) in roots.iter().enumerate() {
                let p = std::path::PathBuf::from(r);
                let name = p.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_else(|| r.clone());
                let resp = egui::CollapsingHeader::new(RichText::new(format!("\u{1F4C1} {name}")).strong()).id_salt(("ws", i)).default_open(true).show(ui, |ui| {
                    tree(ui, &p, 0, &mut open);
                });
                resp.header_response.context_menu(|ui| {
                    if ui.button("Remove from workspace").clicked() {
                        remove = Some(i);
                        ui.close();
                    }
                });
            }
            if roots.is_empty() {
                ui.weak("Use + to add a folder");
            }
        });
        if let Some(i) = remove {
            self.settings.workspace.remove(i);
        }
        if let Some(p) = open {
            self.open_path(p);
        }
    }

    pub fn inc_bar(&mut self, ui: &mut Ui) {
        let mut close = false;
        let mut redo = false;
        let mut from_end = false;
        ui.horizontal(|ui| {
            ui.label("Incremental Search:");
            let r = ui.add(TextEdit::singleline(&mut self.ex.inc.query).id(Id::new("inc_query")).desired_width(240.0));
            if self.ex.inc.focus {
                r.request_focus();
                self.ex.inc.focus = false;
            }
            if r.changed() {
                redo = true;
            }
            if r.lost_focus() && ui.input(|i| i.key_pressed(Key::Enter)) {
                redo = true;
                from_end = true;
                r.request_focus();
            }
            if ui.button("\u{25B2} Previous").clicked() {
                self.find.query = self.ex.inc.query.clone();
                self.find_step(false);
            }
            if ui.button("\u{25BC} Next").clicked() {
                redo = true;
                from_end = true;
            }
            ui.checkbox(&mut self.find.match_case, "Match case");
            ui.checkbox(&mut self.find.whole_word, "Whole word");
            if self.ex.inc.not_found {
                ui.colored_label(Color32::from_rgb(0xc0, 0x30, 0x20), "Phrase not found");
            }
            if ui.input(|i| i.key_pressed(Key::Escape)) {
                close = true;
            }
            ui.with_layout(egui::Layout::right_to_left(Align::Center), |ui| {
                if ui.small_button("\u{00D7}").clicked() {
                    close = true;
                }
            });
        });
        if redo {
            self.inc_find(from_end);
        }
        if close {
            self.ex.inc.open = false;
            self.focus_editor = true;
        }
    }

    pub fn view2_ui(&mut self, ui: &mut Ui) {
        let Some(id) = self.ex.view2 else { return };
        let Some(idx) = self.docs.iter().position(|d| d.id == id) else {
            self.ex.view2 = None;
            return;
        };
        let mut close = false;
        ui.horizontal(|ui| {
            egui::ComboBox::from_id_salt("view2_doc").selected_text(self.docs[idx].title.clone()).show_ui(ui, |ui| {
                for d in &self.docs {
                    if ui.selectable_label(d.id == id, &d.title).clicked() {
                        self.ex.view2 = Some(d.id);
                    }
                }
            });
            ui.with_layout(egui::Layout::right_to_left(Align::Center), |ui| {
                if ui.small_button("\u{00D7}").on_hover_text("Close the second view").clicked() {
                    close = true;
                }
            });
        });
        self.editor_ui(ui, idx, 1);
        if close {
            self.ex.view2 = None;
        }
    }

    pub fn more_dialogs(&mut self, ctx: &egui::Context, cmds: &mut Vec<Cmd>) {
        // Column editor
        if self.ex.col.open {
            let mut open = true;
            let mut apply = false;
            egui::Window::new("Column / Multi-Selection Editor").open(&mut open).collapsible(false).resizable(false).show(ctx, |ui| {
                ui.label("Inserts at the cursor's column on every line of the selection.");
                ui.radio_value(&mut self.ex.col.number_mode, false, "Text to insert");
                ui.add_enabled(!self.ex.col.number_mode, TextEdit::singleline(&mut self.ex.col.text).desired_width(240.0));
                ui.radio_value(&mut self.ex.col.number_mode, true, "Number to insert");
                ui.add_enabled_ui(self.ex.col.number_mode, |ui| {
                    egui::Grid::new("colnum").num_columns(2).show(ui, |ui| {
                        ui.label("Initial number:");
                        ui.text_edit_singleline(&mut self.ex.col.initial);
                        ui.end_row();
                        ui.label("Increase by:");
                        ui.text_edit_singleline(&mut self.ex.col.step);
                        ui.end_row();
                        ui.label("Repeat:");
                        ui.text_edit_singleline(&mut self.ex.col.repeat);
                        ui.end_row();
                    });
                    ui.horizontal(|ui| {
                        ui.radio_value(&mut self.ex.col.radix, 10, "Dec");
                        ui.radio_value(&mut self.ex.col.radix, 16, "Hex");
                        ui.radio_value(&mut self.ex.col.radix, 8, "Oct");
                        ui.radio_value(&mut self.ex.col.radix, 2, "Bin");
                        ui.checkbox(&mut self.ex.col.pad, "Leading zeros");
                    });
                });
                if ui.button("OK").clicked() {
                    apply = true;
                }
            });
            if apply {
                let c = &self.ex.col;
                let (text, number, init, step, rep, radix, pad) = (c.text.clone(), c.number_mode, c.initial.parse::<i64>().unwrap_or(0), c.step.parse::<i64>().unwrap_or(1), c.repeat.parse::<i64>().unwrap_or(1).max(1), c.radix, c.pad);
                let d = &mut self.docs[self.active];
                let width = if pad { 8 } else { 0 };
                crate::text_ops::column_insert(d, |k| if number { tools::format_radix(init + (k as i64 / rep) * step, radix, width) } else { text.clone() });
                self.ex.col.open = false;
            }
            if !open {
                self.ex.col.open = false;
            }
        }

        // Find in files
        if self.ex.fif.open {
            let mut open = true;
            egui::Window::new("Find in Files").open(&mut open).collapsible(false).resizable(false).show(ctx, |ui| {
                egui::Grid::new("fif").num_columns(2).spacing([8.0, 6.0]).show(ui, |ui| {
                    ui.label("Find what:");
                    ui.add(TextEdit::singleline(&mut self.find.query).desired_width(280.0));
                    ui.end_row();
                    ui.label("Filters:");
                    ui.add(TextEdit::singleline(&mut self.ex.fif.filters).desired_width(280.0));
                    ui.end_row();
                    ui.label("Directory:");
                    ui.horizontal(|ui| {
                        ui.add(TextEdit::singleline(&mut self.ex.fif.dir).desired_width(230.0));
                        #[cfg(not(target_arch = "wasm32"))]
                        if ui.button("...").clicked() {
                            if let Some(p) = rfd::FileDialog::new().pick_folder() {
                                self.ex.fif.dir = p.to_string_lossy().into_owned();
                            }
                        }
                    });
                    ui.end_row();
                });
                ui.horizontal(|ui| {
                    ui.checkbox(&mut self.ex.fif.subdirs, "In all sub-folders");
                    ui.checkbox(&mut self.find.match_case, "Match case");
                    ui.checkbox(&mut self.find.whole_word, "Whole word");
                    ui.checkbox(&mut self.find.regex, "Regular expression");
                });
                if ui.button("Find All").clicked() {
                    self.find_in_files();
                }
                if !self.ex.fif.status.is_empty() {
                    ui.label(&self.ex.fif.status);
                }
            });
            if !open {
                self.ex.fif.open = false;
            }
        }

        // Find characters in range
        if self.ex.range.open {
            let mut open = true;
            let mut go: Option<(bool, bool)> = None;
            egui::Window::new("Find characters in range").open(&mut open).collapsible(false).resizable(false).show(ctx, |ui| {
                ui.radio_value(&mut self.ex.range.mode, 0, "ASCII characters (0-127)");
                ui.radio_value(&mut self.ex.range.mode, 1, "Non-ASCII characters (128-65535)");
                ui.radio_value(&mut self.ex.range.mode, 2, "My range:");
                ui.horizontal(|ui| {
                    ui.add_enabled(self.ex.range.mode == 2, TextEdit::singleline(&mut self.ex.range.lo).desired_width(60.0));
                    ui.label("to");
                    ui.add_enabled(self.ex.range.mode == 2, TextEdit::singleline(&mut self.ex.range.hi).desired_width(60.0));
                    ui.label("(decimal)");
                });
                ui.horizontal(|ui| {
                    if ui.button("Next").clicked() {
                        go = Some((true, false));
                    }
                    if ui.button("Previous").clicked() {
                        go = Some((false, false));
                    }
                });
            });
            if let Some((fwd, _)) = go {
                let (lo, hi) = match self.ex.range.mode {
                    0 => (0u32, 127u32),
                    1 => (128, 65535),
                    _ => (self.ex.range.lo.parse().unwrap_or(0), self.ex.range.hi.parse().unwrap_or(127)),
                };
                let saved = (self.find.query.clone(), self.find.regex, self.find.whole_word, self.find.extended);
                self.find.query = format!("[\\x{{{lo:X}}}-\\x{{{hi:X}}}]");
                self.find.regex = true;
                self.find.whole_word = false;
                self.find.extended = false;
                self.find_step(fwd);
                (self.find.query, self.find.regex, self.find.whole_word, self.find.extended) = saved;
            }
            if !open {
                self.ex.range.open = false;
            }
        }

        // Run
        if self.ex.run.open {
            let mut open = true;
            let mut run = false;
            let mut save = false;
            egui::Window::new("Run...").open(&mut open).collapsible(false).default_width(480.0).show(ctx, |ui| {
                ui.label("Variables: $(FULL_CURRENT_PATH) $(CURRENT_DIRECTORY) $(FILE_NAME) $(NAME_PART) $(EXT_PART) $(CURRENT_WORD)");
                ui.add(TextEdit::singleline(&mut self.ex.run.cmd).desired_width(f32::INFINITY));
                ui.horizontal(|ui| {
                    if ui.button("Run").clicked() {
                        run = true;
                    }
                    ui.label("Save as:");
                    ui.add(TextEdit::singleline(&mut self.ex.run.name).desired_width(120.0));
                    if ui.button("Save...").clicked() {
                        save = true;
                    }
                });
                let out = self.ex.run.output.lock().unwrap().clone();
                ScrollArea::vertical().max_height(160.0).show(ui, |ui| {
                    ui.add(egui::Label::new(RichText::new(out).monospace()));
                });
            });
            if run {
                self.run_external();
            }
            if save && !self.ex.run.cmd.is_empty() {
                let name = if self.ex.run.name.is_empty() { self.ex.run.cmd.clone() } else { self.ex.run.name.clone() };
                self.settings.run_cmds.push((name, self.ex.run.cmd.clone()));
            }
            if !open {
                self.ex.run.open = false;
            }
        }

        // Hash generator
        if self.ex.hash.open {
            let mut open = true;
            let mut gen: Option<u8> = None;
            egui::Window::new("Generate hash").open(&mut open).collapsible(false).default_width(460.0).show(ctx, |ui| {
                ui.horizontal(|ui| {
                    for (i, n) in tools::HASHES.iter().enumerate() {
                        ui.selectable_value(&mut self.ex.hash.kind, i, *n);
                    }
                });
                ui.add(TextEdit::multiline(&mut self.ex.hash.input).desired_rows(4).desired_width(f32::INFINITY).hint_text("Text to hash"));
                ui.horizontal(|ui| {
                    if ui.button("Generate from this text").clicked() {
                        gen = Some(0);
                    }
                    if ui.button("From selection").clicked() {
                        gen = Some(1);
                    }
                    #[cfg(not(target_arch = "wasm32"))]
                    if ui.button("From file...").clicked() {
                        gen = Some(2);
                    }
                });
                if !self.ex.hash.result.is_empty() {
                    ui.add(TextEdit::singleline(&mut self.ex.hash.result.clone()).font(egui::TextStyle::Monospace).desired_width(f32::INFINITY));
                    if ui.button("Copy").clicked() {
                        ctx.copy_text(self.ex.hash.result.clone());
                    }
                    if ui.button("Insert at cursor").clicked() {
                        let r = self.ex.hash.result.clone();
                        crate::text_ops::insert_text(&mut self.docs[self.active], &r);
                    }
                }
            });
            if let Some(g) = gen {
                let k = self.ex.hash.kind;
                match g {
                    0 => self.ex.hash.result = tools::hash(k, self.ex.hash.input.as_bytes()),
                    1 => {
                        let t = self.docs[self.active].selected_text();
                        self.ex.hash.result = tools::hash(k, t.as_bytes());
                    }
                    _ => {
                        #[cfg(not(target_arch = "wasm32"))]
                        if let Some(p) = rfd::FileDialog::new().pick_file() {
                            if let Ok(b) = std::fs::read(&p) {
                                self.ex.hash.result = tools::hash(k, &b);
                            }
                        }
                    }
                }
            }
            if !open {
                self.ex.hash.open = false;
            }
        }

        #[cfg(target_arch = "wasm32")]
        if let Some((id, name)) = self.ex.save_as.as_mut() {
            let mut open = true;
            let mut save = false;
            let mut cancel = false;
            egui::Window::new("Save as").open(&mut open).collapsible(false).resizable(false).show(ctx, |ui| {
                let response = ui.add(TextEdit::singleline(name).desired_width(260.0));
                if response.lost_focus() && ui.input(|i| i.key_pressed(egui::Key::Enter)) {
                    save = !name.trim().is_empty();
                }
                ui.horizontal(|ui| {
                    save |= ui.add_enabled(!name.trim().is_empty(), egui::Button::new("Save")).clicked();
                    cancel = ui.button("Cancel").clicked() || ui.input(|i| i.key_pressed(egui::Key::Escape));
                });
            });
            if !open || cancel {
                self.ex.save_as = None;
            } else if save {
                if let Some(index) = self.docs.iter().position(|doc| doc.id == *id) {
                    self.docs[index].title = name.trim().to_owned();
                    self.save_doc(index, false);
                }
                self.ex.save_as = None;
            }
        }

        // Rename
        if self.ex.rename.is_some() {
            let mut open = true;
            let mut ok = false;
            egui::Window::new("Rename").open(&mut open).collapsible(false).resizable(false).show(ctx, |ui| {
                if let Some(name) = self.ex.rename.as_mut() {
                    ui.add(TextEdit::singleline(name).desired_width(260.0));
                }
                if ui.button("OK").clicked() {
                    ok = true;
                }
            });
            if ok {
                let new = self.ex.rename.take().unwrap_or_default();
                let d = &mut self.docs[self.active];
                if let Some(p) = d.path.clone() {
                    let np = p.with_file_name(&new);
                    if std::fs::rename(&p, &np).is_ok() {
                        d.path = Some(np);
                        d.title = new;
                    } else {
                        self.find.status = "Rename failed".into();
                    }
                } else {
                    d.title = new;
                }
                self.renumber_new_tabs();
            } else if !open {
                self.ex.rename = None;
            }
        }

        // Macros
        if self.ex.macro_dialog {
            let mut open = true;
            let mut run = false;
            egui::Window::new("Run a Macro Multiple Times").open(&mut open).collapsible(false).resizable(false).show(ctx, |ui| {
                ui.horizontal(|ui| {
                    ui.add_enabled(!self.ex.macro_to_end, TextEdit::singleline(&mut self.ex.macro_times).desired_width(50.0));
                    ui.label("times");
                });
                ui.checkbox(&mut self.ex.macro_to_end, "Run until the end of the file");
                if ui.button("Run").clicked() {
                    run = true;
                }
            });
            if run {
                let steps = self.ex.last_macro.clone();
                let n = if self.ex.macro_to_end { self.docs[self.active].line_count() } else { self.ex.macro_times.parse::<usize>().unwrap_or(1) };
                let start_line = self.docs[self.active].line_col(self.docs[self.active].cursor.0).0;
                for _ in 0..n.min(10_000) {
                    self.play_macro(ctx, &steps);
                    if self.ex.macro_to_end {
                        let d = &self.docs[self.active];
                        if d.line_col(d.cursor.0).0 >= d.line_count() && start_line > 0 {
                            break;
                        }
                    }
                }
                self.ex.macro_dialog = false;
            }
            if !open {
                self.ex.macro_dialog = false;
            }
        }

        // Post-it
        if self.ex.postit {
            let mut open = true;
            egui::Window::new("Post-It").open(&mut open).default_size([260.0, 200.0]).show(ctx, |ui| {
                ui.add(TextEdit::multiline(&mut self.ex.postit_text).desired_width(f32::INFINITY).desired_rows(8).hint_text("Quick notes (kept while the program runs)"));
            });
            if !open {
                self.ex.postit = false;
            }
        }

        // Style configurator (themes)
        if self.ex.style_cfg {
            let mut open = true;
            let mut pick: Option<usize> = None;
            egui::Window::new("Style Configurator").open(&mut open).collapsible(false).resizable(false).show(ctx, |ui| {
                ui.label("Select theme:");
                for (i, t) in THEMES.iter().enumerate() {
                    if ui.selectable_label(self.settings.theme == i, t.name).clicked() {
                        pick = Some(i);
                    }
                }
                ui.separator();
                ui.horizontal(|ui| {
                    for (kind, name) in [(Kind::Keyword, "keyword"), (Kind::Type, "type"), (Kind::Str, "string"), (Kind::Comment, "comment"), (Kind::Number, "number")] {
                        ui.label(RichText::new(name).monospace().color(crate::syntax::color(kind, self.settings.theme)).background_color(THEMES[self.settings.theme.min(THEMES.len() - 1)].bg));
                    }
                });
            });
            if let Some(i) = pick {
                cmds.push(Cmd::Theme(i));
            }
            if !open {
                self.ex.style_cfg = false;
            }
        }

        // Shortcut list
        if self.ex.shortcuts {
            let mut open = true;
            egui::Window::new("Shortcut Mapper").open(&mut open).collapsible(false).default_width(380.0).show(ctx, |ui| {
                ScrollArea::vertical().max_height(360.0).show(ui, |ui| {
                    egui::Grid::new("shortcuts").num_columns(2).striped(true).show(ui, |ui| {
                        for (k, v) in SHORTCUTS {
                            ui.label(*k);
                            ui.label(RichText::new(*v).monospace());
                            ui.end_row();
                        }
                    });
                });
            });
            if !open {
                self.ex.shortcuts = false;
            }
        }
    }
}

const SHORTCUTS: &[(&str, &str)] = &[
    ("New / Open / Save", "Ctrl+N / Ctrl+O / Ctrl+S"),
    ("Save As / Save All", "Ctrl+Alt+S / Ctrl+Shift+S"),
    ("Close / Close All", "Ctrl+W / Ctrl+Shift+W"),
    ("Find / Replace / Go to", "Ctrl+F / Ctrl+H / Ctrl+G"),
    ("Find in Files", "Ctrl+Shift+F"),
    ("Find Next / Previous", "F3 / Shift+F3"),
    ("Select and Find Next / Previous", "Ctrl+F3 / Ctrl+Shift+F3"),
    ("Incremental Search", "Ctrl+Alt+I"),
    ("Next / Previous Search Result", "F4 / Shift+F4"),
    ("Duplicate / Delete Line", "Ctrl+D / Ctrl+L"),
    ("Move Line Up / Down", "Ctrl+Shift+Up / Down"),
    ("Join Lines", "Ctrl+J"),
    ("UPPERCASE / lowercase", "Ctrl+Shift+U / Ctrl+U"),
    ("Toggle Line Comment", "Ctrl+Q"),
    ("Word Completion", "Ctrl+Enter"),
    ("Go to Matching Brace", "Ctrl+B"),
    ("Toggle / Next / Previous Bookmark", "Ctrl+F2 / F2 / Shift+F2"),
    ("Next / Previous Tab", "Ctrl+PgDn / Ctrl+PgUp"),
    ("Zoom In / Out / Reset", "Ctrl+= / Ctrl+- / Ctrl+0"),
    ("Full Screen / Distraction Free", "F11 / F12"),
    ("Start / Stop Recording Macro", "Ctrl+Shift+R"),
    ("Play Macro", "Ctrl+Shift+P"),
    ("Indent / Unindent", "Tab / Shift+Tab"),
];

fn tree(ui: &mut Ui, dir: &std::path::Path, depth: usize, open: &mut Option<std::path::PathBuf>) {
    if depth > 8 {
        return;
    }
    let Ok(rd) = std::fs::read_dir(dir) else { return };
    let mut entries: Vec<_> = rd.flatten().filter(|e| !e.file_name().to_string_lossy().starts_with('.')).collect();
    entries.sort_by_key(|e| (!e.path().is_dir(), e.file_name().to_string_lossy().to_lowercase()));
    for e in entries.into_iter().take(500) {
        let p = e.path();
        let name = e.file_name().to_string_lossy().into_owned();
        if p.is_dir() {
            egui::CollapsingHeader::new(format!("\u{1F4C1} {name}")).id_salt(p.to_string_lossy().into_owned()).show(ui, |ui| tree(ui, &p, depth + 1, open));
        } else if ui.add(egui::Label::new(format!("\u{1F4C4} {name}")).sense(Sense::click())).clicked() {
            *open = Some(p);
        }
    }
}

#[allow(dead_code)]
fn _unused(_: MacroStep) {}
