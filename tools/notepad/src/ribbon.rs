//! The File ribbon shares command dispatch and document state with the menus.
use crate::app::{Cmd, NotepadApp};
use crate::icons::{paint, Icon};
use crate::ui::{pal, Pal};
use eframe::egui::{self, pos2, vec2, Align2, FontId, Rect, Sense, Stroke, Ui};

struct Action(Icon, &'static str, &'static str, Cmd);

impl NotepadApp {
    pub fn quick_access(&self, ui: &mut Ui, cmds: &mut Vec<Cmd>) {
        let p = pal(self.settings.dark);
        let doc = &self.docs[self.active];
        let (bar, _) = ui.allocate_exact_size(vec2(ui.available_width(), 32.), Sense::hover());
        let mut x = bar.left();
        for (icon, tip, cmd) in [
            (Icon::Save, "Save", Cmd::Save),
            (Icon::Undo, "Undo", Cmd::Undo),
            (Icon::Redo, "Redo", Cmd::Redo),
            (Icon::Wrap, "Word wrap", Cmd::ToggleWrap),
        ] {
            let rect = Rect::from_min_size(pos2(x, bar.top()), vec2(32., 32.));
            let response = ui
                .interact(rect, ui.scope_id().with(tip), Sense::click())
                .on_hover_text(tip);
            let on = cmd == Cmd::ToggleWrap && self.settings.wrap;
            if on || response.hovered() || response.has_focus() {
                ui.painter()
                    .rect_filled(rect, 8., if on { p.sel } else { p.hover });
            }
            paint(
                ui,
                Rect::from_center_size(rect.center(), vec2(16., 16.)),
                icon,
                if on || cmd == Cmd::Save {
                    p.accent
                } else {
                    p.ink
                },
            );
            if response.clicked() {
                cmds.push(cmd);
            }
            x += 36.;
        }
        let wide = bar.width() > 650.;
        let mut search = bar;
        search.min.x = search.max.x - if wide { 210. } else { 32. };
        let find = ui
            .interact(search, ui.scope_id().with("quick-find"), Sense::click())
            .on_hover_text("Find in document (Ctrl+F)");
        ui.painter()
            .rect_filled(search, 16., if find.hovered() { p.hover } else { p.bg });
        ui.painter().rect_stroke(
            search,
            16.,
            Stroke::new(1., p.border),
            egui::StrokeKind::Inside,
        );
        paint(
            ui,
            Rect::from_center_size(pos2(search.left() + 16., search.center().y), vec2(16., 16.)),
            Icon::Find,
            p.muted,
        );
        if wide {
            ui.painter().text(
                pos2(search.left() + 32., search.center().y),
                Align2::LEFT_CENTER,
                "Search in document",
                FontId::proportional(12.),
                p.muted,
            );
        }
        if find.clicked() {
            cmds.push(Cmd::Find);
        }
        let mut title = bar;
        title.min.x = x;
        title.max.x = search.left() - 4.;
        if title.width() > 32. {
            let center = if wide {
                bar.center().x
            } else {
                title.center().x
            };
            let text = if doc.modified {
                format!("•  {}", doc.title)
            } else {
                doc.title.clone()
            };
            let resp = ui
                .interact(title, ui.scope_id().with("quick-title"), Sense::click())
                .on_hover_text(format!("Rename {}", doc.title));
            let painter = ui.painter().with_clip_rect(title);
            let bounds = painter.text(
                pos2(center, title.center().y),
                Align2::CENTER_CENTER,
                text,
                FontId::new(14., egui::FontFamily::Name("strong".into())),
                if resp.hovered() { p.accent } else { p.ink },
            );
            if wide && bounds.right() + 100. < title.right() {
                let state = if doc.read_only {
                    "Read-only"
                } else if doc.modified {
                    "Modified"
                } else if doc.path.is_none() {
                    doc.lang.name()
                } else {
                    "Saved"
                };
                painter.text(
                    pos2(bounds.right() + 14., title.center().y),
                    Align2::LEFT_CENTER,
                    state,
                    FontId::proportional(11.),
                    p.muted,
                );
            }
            if resp.clicked() {
                cmds.push(Cmd::RenameFile);
            }
        }
    }

    pub fn ribbon_collapse(&self, ui: &mut Ui, cmds: &mut Vec<Cmd>) {
        let p = pal(self.settings.dark);
        let open = self.settings.show_toolbar;
        let (rect, response) = ui.allocate_exact_size(vec2(32., 26.), Sense::click());
        let response = response.on_hover_text(if open {
            "Collapse File ribbon"
        } else {
            "Expand File ribbon"
        });
        if response.hovered() || response.has_focus() {
            ui.painter().rect_filled(rect, 8., p.hover);
        }
        let c = rect.center();
        let d = if open { 2.5 } else { -2.5 };
        ui.painter().add(egui::Shape::line(
            vec![c + vec2(-5., d), c + vec2(0., -d), c + vec2(5., d)],
            Stroke::new(1.5, p.dim),
        ));
        if response.clicked() {
            cmds.push(Cmd::ToggleToolbar);
        }
    }

    pub fn toolbar(&self, ui: &mut Ui, cmds: &mut Vec<Cmd>) {
        let p = pal(self.settings.dark);
        let doc = &self.docs[self.active];
        let groups: &[(&str, &[Action])] = &[
            (
                "Document",
                &[
                    Action(Icon::New, "New", "New document (Ctrl+N)", Cmd::New),
                    Action(Icon::Open, "Open", "Open a file (Ctrl+O)", Cmd::Open),
                ],
            ),
            (
                "Save",
                &[
                    Action(Icon::Save, "Save", "Save current file (Ctrl+S)", Cmd::Save),
                    Action(
                        Icon::SaveAs,
                        "Save as",
                        "Save under a new name (Ctrl+Alt+S)",
                        Cmd::SaveAs,
                    ),
                    Action(
                        Icon::SaveAll,
                        "Save all",
                        "Save all modified files (Ctrl+Shift+S)",
                        Cmd::SaveAll,
                    ),
                ],
            ),
            (
                "Properties",
                &[
                    Action(
                        Icon::Rename,
                        "Rename",
                        "Rename current file",
                        Cmd::RenameFile,
                    ),
                    Action(
                        Icon::Summary,
                        "Summary",
                        "Show document statistics",
                        Cmd::Summary,
                    ),
                    Action(
                        Icon::Lock,
                        "Read only",
                        "Toggle read-only mode",
                        Cmd::ToggleReadOnly,
                    ),
                ],
            ),
            (
                "Tabs",
                &[
                    Action(
                        Icon::Pushpin,
                        if doc.pinned { "Unpin" } else { "Pin tab" },
                        "Toggle tab pin",
                        Cmd::PinTab,
                    ),
                    Action(Icon::Close, "Close", "Close this tab (Ctrl+W)", Cmd::Close),
                    Action(
                        Icon::CloseOthers,
                        "Close others",
                        "Close all other tabs",
                        Cmd::CloseOthers,
                    ),
                ],
            ),
        ];
        egui::Frame::new()
            .fill(p.surface)
            .stroke(Stroke::new(1., p.border))
            .corner_radius(8)
            .show(ui, |ui| {
                ui.set_min_width(ui.available_width());
                let available = ui.available_width();
                let width = |items: &[Action]| {
                    22. + items.iter().map(|a| button_width(a.1) + 2.).sum::<f32>()
                };
                let total: f32 = groups.iter().map(|g| width(g.1)).sum();
                let mut remaining = available - if total > available { 56. } else { 0. };
                let mut count = 0;
                for (_, items) in groups {
                    remaining -= width(items);
                    if remaining < 0. {
                        break;
                    }
                    count += 1;
                }
                let selected = |cmd| match cmd {
                    Cmd::PinTab => doc.pinned,
                    Cmd::ToggleReadOnly => doc.read_only,
                    _ => false,
                };
                ui.horizontal(|ui| {
                    ui.spacing_mut().item_spacing.x = 2.;
                    ui.set_min_height(100.);
                    for (index, (label, items)) in groups[..count].iter().enumerate() {
                        let start = ui.cursor().min;
                        ui.add_space(10.);
                        for Action(icon, text, tip, cmd) in *items {
                            if ribbon_button(ui, &p, *icon, text, tip, selected(*cmd)) {
                                cmds.push(*cmd);
                            }
                        }
                        ui.add_space(8.);
                        let right = ui.cursor().left();
                        ui.painter().text(
                            pos2((start.x + right) * 0.5, start.y + 86.),
                            Align2::CENTER_CENTER,
                            *label,
                            FontId::proportional(11.),
                            p.muted,
                        );
                        if index + 1 < groups.len() {
                            ui.painter().vline(
                                right,
                                start.y + 7.0..=start.y + 93.,
                                Stroke::new(1., p.border),
                            );
                        }
                    }
                    if count < groups.len() {
                        ui.add_space((ui.available_width() - 56.).max(0.));
                        let (rect, resp) = ui.allocate_exact_size(vec2(54., 86.), Sense::click());
                        let resp = resp.on_hover_text("More tools");
                        if resp.hovered() || resp.has_focus() {
                            ui.painter().rect_filled(rect, 8., p.sel);
                        }
                        for dx in [-7., 0., 7.] {
                            ui.painter().circle_filled(
                                pos2(rect.center().x + dx, rect.center().y - 10.),
                                1.6,
                                p.accent,
                            );
                        }
                        ui.painter().text(
                            pos2(rect.center().x, rect.center().y + 14.),
                            Align2::CENTER_CENTER,
                            "More",
                            FontId::proportional(12.),
                            p.accent,
                        );
                        let menu_width = (ui.ctx().content_rect().width() - 24.).clamp(1., 340.);
                        egui::Popup::menu(&resp).width(menu_width).show(|ui| {
                            egui::ScrollArea::vertical()
                                .max_height(320.)
                                .show(ui, |ui| {
                                    for (label, items) in &groups[count..] {
                                        ui.label(
                                            egui::RichText::new(*label).size(12.).color(p.accent),
                                        );
                                        for Action(icon, text, tip, cmd) in *items {
                                            let (r, resp) = ui.allocate_exact_size(
                                                vec2(ui.available_width(), 34.),
                                                Sense::click(),
                                            );
                                            let resp = resp.on_hover_text(*tip);
                                            if resp.hovered() || selected(*cmd) {
                                                ui.painter().rect_filled(r, 8., p.hover);
                                            }
                                            paint(
                                                ui,
                                                Rect::from_center_size(
                                                    pos2(r.left() + 17., r.center().y),
                                                    vec2(17., 17.),
                                                ),
                                                *icon,
                                                p.ink,
                                            );
                                            ui.painter().text(
                                                pos2(r.left() + 38., r.center().y),
                                                Align2::LEFT_CENTER,
                                                *text,
                                                FontId::proportional(13.),
                                                p.ink,
                                            );
                                            if resp.clicked() {
                                                cmds.push(*cmd);
                                                ui.close();
                                            }
                                        }
                                    }
                                });
                        });
                    }
                });
            });
    }
}

fn button_width(label: &str) -> f32 {
    (label.len() as f32 * 6.5 + 14.).max(48.)
}

fn ribbon_button(ui: &mut Ui, p: &Pal, icon: Icon, label: &str, tip: &str, on: bool) -> bool {
    let width = button_width(label);
    let (area, _) = ui.allocate_exact_size(vec2(width, 100.), Sense::hover());
    let rect = Rect::from_min_size(area.min + vec2(0., 10.), vec2(width, 62.));
    let response = ui
        .interact(rect, ui.scope_id().with(label), Sense::click())
        .on_hover_text(tip);
    let hovered = response.hovered() || response.has_focus();
    if on || hovered {
        ui.painter()
            .rect_filled(rect, 8., if on { p.sel } else { p.hover });
    }
    let ink = if on || hovered { p.accent } else { p.ink };
    paint(
        ui,
        Rect::from_center_size(pos2(rect.center().x, rect.top() + 18.), vec2(24., 24.)),
        icon,
        p.accent,
    );
    ui.painter().text(
        pos2(rect.center().x, rect.top() + 46.),
        Align2::CENTER_CENTER,
        label,
        FontId::proportional(12.),
        ink,
    );
    response.clicked()
}
