//! Line icons drawn with the painter, in convertFlow's style: simple outline, round caps and joins.

use eframe::egui::{self, epaint::PathStroke, pos2, vec2, Color32, Pos2, Rect, Response, Sense, Shape, Stroke, StrokeKind, Ui};

#[derive(Clone, Copy, PartialEq)]
pub enum Icon {
    New,
    Open,
    Save,
    SaveAll,
    Close,
    Cut,
    Copy,
    Paste,
    Undo,
    Redo,
    Find,
    Replace,
    ZoomIn,
    ZoomOut,
    Wrap,
    Pilcrow,
    Bookmark,
    Pin,
    SaveAs,
    Rename,
    Summary,
    Pushpin,
    Lock,
    CloseOthers,
}

/// Draw `icon` centred in `rect` (designed on a 16 × 16 grid).
pub fn paint(ui: &Ui, rect: Rect, icon: Icon, color: Color32) {
    let s = Stroke::new(1.5, color);
    let k = rect.width().min(rect.height()) / 16.0;
    let o = rect.center() - vec2(8.0, 8.0) * k;
    let p = |x: f32, y: f32| -> Pos2 { pos2(o.x + x * k, o.y + y * k) };
    let painter = ui.painter();
    let line = |pts: &[(f32, f32)]| painter.add(Shape::line(pts.iter().map(|&(x, y)| p(x, y)).collect(), PathStroke::new(s.width, s.color)));
    let poly = |pts: &[(f32, f32)]| painter.add(Shape::closed_line(pts.iter().map(|&(x, y)| p(x, y)).collect(), PathStroke::new(s.width, s.color)));
    let arc = |cx: f32, cy: f32, r: f32, a0: f32, a1: f32| {
        let pts: Vec<Pos2> = (0..=16).map(|i| { let a = a0 + (a1 - a0) * i as f32 / 16.0; p(cx + r * a.cos(), cy + r * a.sin()) }).collect();
        painter.add(Shape::line(pts, PathStroke::new(s.width, s.color)));
    };
    let circle = |cx: f32, cy: f32, r: f32| painter.circle_stroke(p(cx, cy), r * k, s);
    let boxed = |x0: f32, y0: f32, x1: f32, y1: f32, r: f32| painter.rect_stroke(Rect::from_two_pos(p(x0, y0), p(x1, y1)), r * k, s, StrokeKind::Middle);
    use std::f32::consts::PI;
    match icon {
        Icon::New => {
            poly(&[(3.5, 1.5), (9.5, 1.5), (12.5, 4.5), (12.5, 14.5), (3.5, 14.5)]);
            line(&[(9.5, 1.5), (9.5, 4.5), (12.5, 4.5)]);
            line(&[(6.0, 9.5), (10.0, 9.5)]);
            line(&[(8.0, 7.5), (8.0, 11.5)]);
        }
        Icon::Open => {
            line(&[(1.5, 4.0), (1.5, 13.0), (13.0, 13.0), (14.5, 7.0), (4.0, 7.0), (2.5, 13.0)]);
            line(&[(1.5, 4.0), (1.5, 2.5), (6.0, 2.5), (7.5, 4.0), (12.5, 4.0), (12.5, 7.0)]);
        }
        Icon::Save => {
            poly(&[(2.5, 2.5), (11.5, 2.5), (13.5, 4.5), (13.5, 13.5), (2.5, 13.5)]);
            line(&[(5.0, 2.5), (5.0, 6.0), (10.0, 6.0), (10.0, 2.5)]);
            boxed(4.5, 9.0, 11.5, 13.5, 0.5);
        }
        Icon::SaveAll => {
            poly(&[(1.5, 4.5), (9.5, 4.5), (11.0, 6.0), (11.0, 13.5), (1.5, 13.5)]);
            line(&[(3.5, 4.5), (3.5, 7.0), (7.5, 7.0), (7.5, 4.5)]);
            line(&[(4.0, 2.0), (12.0, 2.0), (13.5, 3.5), (13.5, 10.5)]);
        }
        Icon::Close => {
            line(&[(4.0, 4.0), (12.0, 12.0)]);
            line(&[(12.0, 4.0), (4.0, 12.0)]);
        }
        Icon::Cut => {
            circle(4.5, 12.0, 2.2);
            circle(11.5, 12.0, 2.2);
            line(&[(5.6, 10.1), (11.5, 2.0)]);
            line(&[(10.4, 10.1), (4.5, 2.0)]);
        }
        Icon::Copy => {
            boxed(5.5, 5.5, 13.5, 14.0, 1.0);
            line(&[(10.5, 5.5), (10.5, 2.5), (2.5, 2.5), (2.5, 10.5), (5.5, 10.5)]);
        }
        Icon::Paste => {
            boxed(2.5, 3.5, 13.5, 14.5, 1.0);
            boxed(5.5, 1.5, 10.5, 5.0, 1.0);
            line(&[(5.0, 9.0), (11.0, 9.0)]);
            line(&[(5.0, 11.8), (9.0, 11.8)]);
        }
        Icon::Undo => {
            line(&[(5.0, 3.0), (2.5, 5.8), (5.0, 8.6)]);
            line(&[(2.5, 5.8), (9.5, 5.8)]);
            arc(9.5, 9.3, 3.5, -PI / 2.0, PI / 2.0);
            line(&[(9.5, 12.8), (5.5, 12.8)]);
        }
        Icon::Redo => {
            line(&[(11.0, 3.0), (13.5, 5.8), (11.0, 8.6)]);
            line(&[(13.5, 5.8), (6.5, 5.8)]);
            arc(6.5, 9.3, 3.5, PI / 2.0, PI * 1.5);
            line(&[(6.5, 12.8), (10.5, 12.8)]);
        }
        Icon::Find => {
            circle(6.8, 6.8, 4.3);
            line(&[(10.0, 10.0), (14.0, 14.0)]);
        }
        Icon::Replace => {
            line(&[(2.0, 5.0), (13.0, 5.0)]);
            line(&[(10.5, 2.5), (13.0, 5.0), (10.5, 7.5)]);
            line(&[(14.0, 11.0), (3.0, 11.0)]);
            line(&[(5.5, 8.5), (3.0, 11.0), (5.5, 13.5)]);
        }
        Icon::ZoomIn | Icon::ZoomOut => {
            circle(6.8, 6.8, 4.3);
            line(&[(10.0, 10.0), (14.0, 14.0)]);
            line(&[(4.6, 6.8), (9.0, 6.8)]);
            if icon == Icon::ZoomIn {
                line(&[(6.8, 4.6), (6.8, 9.0)]);
            }
        }
        Icon::Wrap => {
            line(&[(2.0, 4.0), (14.0, 4.0)]);
            line(&[(2.0, 12.0), (6.0, 12.0)]);
            line(&[(2.0, 8.0), (11.5, 8.0)]);
            arc(11.5, 10.0, 2.0, -PI / 2.0, PI / 2.0);
            line(&[(11.5, 12.0), (8.5, 12.0)]);
            line(&[(10.0, 10.5), (8.5, 12.0), (10.0, 13.5)]);
        }
        Icon::Pilcrow => {
            line(&[(10.0, 2.5), (10.0, 13.5)]);
            line(&[(6.5, 2.5), (6.5, 13.5)]);
            line(&[(10.0, 2.5), (6.5, 2.5)]);
            arc(6.5, 5.5, 3.0, PI / 2.0, PI * 1.5);
            line(&[(6.5, 8.5), (10.0, 8.5)]);
        }
        Icon::Bookmark => {
            line(&[(4.0, 2.0), (12.0, 2.0), (12.0, 14.0), (8.0, 10.8), (4.0, 14.0)]);
            line(&[(4.0, 2.0), (4.0, 14.0)]);
        }
        Icon::SaveAs => {
            line(&[(6.,13.5),(2.,13.5),(2.,2.),(10.,2.),(13.,5.),(13.,6.)]);
            line(&[(5.,2.),(5.,6.),(10.,6.),(10.,2.)]);
            poly(&[(7.5,14.),(8.,11.5),(13.,6.5),(15.,8.5),(10.,13.5)]);
        }
        Icon::Rename => {
            poly(&[(2.,12.),(2.6,9.3),(11.,1.),(14.,4.),(5.6,12.)]);
            line(&[(9.,3.),(12.,6.)]);
            line(&[(2.,15.),(14.,15.)]);
        }
        Icon::Summary => {
            boxed(2.5,1.5,13.5,14.5,1.);
            for y in [5.,8.,11.] { line(&[(5.,y),(if y==11. {9.}else{11.},y)]); }
        }
        Icon::Pushpin => {
            poly(&[(4.,2.),(12.,2.),(10.5,4.),(10.5,7.),(13.,10.),(3.,10.),(5.5,7.),(5.5,4.)]);
            line(&[(8.,10.),(8.,15.)]);
        }
        Icon::Lock => {
            boxed(2.5,7.,13.5,14.5,1.5);
            arc(8.,5.,3.5,PI,2.*PI);
            for x in [4.5,11.5] { line(&[(x,5.),(x,7.)]); }
            line(&[(8.,10.),(8.,11.5)]);
        }
        Icon::CloseOthers => {
            boxed(1.5,4.5,11.5,14.,1.);
            line(&[(4.,2.),(14.5,2.),(14.5,11.)]);
            line(&[(4.5,7.3),(8.5,11.3)]);
            line(&[(8.5,7.3),(4.5,11.3)]);
        }
        Icon::Pin => {
            painter.circle_filled(p(8.0, 8.0), 3.0 * k, color);
        }
    }
}

/// A flat 32 × 32 toolbar button holding `icon` (8 px corners, hover panel fill), with a hover tip.
pub fn button(ui: &mut Ui, icon: Icon, tip: &str) -> Response {
    toggle(ui, icon, tip, false)
}

/// [`button`] that shows `on` as a selected state: the accent at low strength with an accent icon.
pub fn toggle(ui: &mut Ui, icon: Icon, tip: &str, on: bool) -> Response {
    let (rect, resp) = ui.allocate_exact_size(vec2(32.0, 32.0), Sense::click());
    let resp = resp.on_hover_text(tip);
    let pal = crate::ui::pal(ui.visuals().dark_mode);
    if on {
        ui.painter().rect_filled(rect, 8.0, pal.sel);
    } else if resp.hovered() || resp.has_focus() {
        ui.painter().rect_filled(rect, 8.0, pal.hover);
    }
    let col = if on { pal.accent } else if resp.hovered() { pal.ink } else { pal.dim };
    paint(ui, Rect::from_center_size(rect.center(), vec2(18.0, 18.0)), icon, col);
    resp
}

/// A ribbon-style button: the icon above a short label (62 × 50), with a hover tip and an optional selected state.
pub fn labeled(ui: &mut Ui, icon: Icon, label: &str, tip: &str, on: bool) -> Response {
    let (rect, resp) = ui.allocate_exact_size(vec2(62.0, 50.0), Sense::click());
    let resp = resp.on_hover_text(tip);
    let pal = crate::ui::pal(ui.visuals().dark_mode);
    if on {
        ui.painter().rect_filled(rect, 6.0, pal.sel);
    } else if resp.hovered() || resp.has_focus() {
        ui.painter().rect_filled(rect, 6.0, pal.hover);
    }
    let col = if on { pal.accent } else if resp.hovered() { pal.ink } else { pal.dim };
    paint(ui, Rect::from_center_size(egui::pos2(rect.center().x, rect.min.y + 17.0), vec2(20.0, 20.0)), icon, col);
    ui.painter().text(egui::pos2(rect.center().x, rect.max.y - 9.0), egui::Align2::CENTER_CENTER, label, egui::FontId::proportional(10.5), if on { pal.accent } else { pal.dim });
    resp
}

/// A small × for closing a tab.
pub fn close_x(ui: &mut Ui) -> Response {
    let (rect, resp) = ui.allocate_exact_size(vec2(18.0, 18.0), Sense::click());
    let pal = crate::ui::pal(ui.visuals().dark_mode);
    if resp.hovered() {
        ui.painter().rect_filled(rect, 6.0, pal.panel);
    }
    paint(ui, Rect::from_center_size(rect.center(), vec2(10.0, 10.0)), Icon::Close, if resp.hovered() { pal.err } else { pal.muted });
    resp.on_hover_text("Close (Ctrl+W)")
}

#[allow(dead_code)]
fn _unused(_: egui::Ui) {}
