//! What the screen shows of a picture's colours: its colour profile, 32-bit light, Proof Colours and Gamut Warning.
//! The engine keeps these out of the composite, as they never belong to the picture itself.
use std::sync::Arc;

use photocraft_color::ColorMode;
use photocraft_color::convert::{linear_to_srgb, srgb_to_linear};
use photocraft_doc::{Document, SampleType};
use photocraft_engine::Session;
use photocraft_engine::color_cmds::ColorExt;
use photocraft_engine::display_color::CanvasDisplay;

/// Cells along each side of the colour table.
const SIDE: usize = 33;

/// The way from a picture's colours to the screen's. Pictures that go to the screen as they are have none.
pub struct Glass {
    key: u64,
    display: Arc<CanvasDisplay>,
    /// `SIDE`³ colours, red fastest; the fourth value tells the colours that can't be printed. Without it `display` does all.
    table: Option<Vec<[f32; 4]>>,
    /// The colour over those that can't be printed, how much of it shows, and whether the two mix as light.
    warning: Option<([f32; 3], f32, bool)>,
    /// The factor and the power of the 32-bit preview.
    light: Option<(f32, f32)>,
}

impl PartialEq for Glass {
    fn eq(&self, other: &Self) -> bool {
        self.key == other.key && self.warning == other.warning
    }
}

impl Glass {
    /// The glass `session` shows `doc` through. `before` is used again while nothing about it changed.
    pub fn of(session: &Session, doc: &Document, before: Option<Arc<Self>>) -> Option<Arc<Self>> {
        let color = session.color();
        let display = color.canvas_display(doc).ok()?;
        let proof = color.proof_ref(doc.id).map_or((false, false), |p| (p.enabled, p.gamut_warning));
        let hdr = color.hdr_preview(doc);
        if display.is_identity() && proof == (false, false) && hdr.is_none() {
            return None;
        }
        let warning = proof.1.then(|| {
            let look = &session.prefs().transparency_and_gamut;
            let light = doc.mode == ColorMode::Rgb && doc.depth == SampleType::U8 && display.monitor_is_srgb;
            (look.gamut_color().map(|v| f32::from(v) / 255.0), look.gamut_warning_opacity as f32 / 100.0, light)
        });
        let key = color.display_signature(doc);
        if let Some(b) = before.filter(|b| b.key == key && b.warning == warning) {
            return Some(b);
        }
        let table = if proof == (false, false) && hdr.is_none() {
            None
        } else {
            let bytes = color.gpu_canvas_lut_for(doc, SIDE, None).ok()?;
            Some(match bytes {
                Some(b) => b.as_chunks::<4>().0.iter().map(|c| c.map(|v| f32::from(v) / 255.0)).collect(),
                None => straight(),
            })
        };
        let light = hdr.map(|h| (h.exposure.exp2(), 1.0 / h.gamma));
        Some(Arc::new(Self { key, display, table, warning, light }))
    }

    /// One row of colours, not multiplied by their alpha, as the screen's premultiplied bytes.
    pub fn row(&self, from: impl Iterator<Item = [f32; 4]>, out: &mut [[u8; 4]]) {
        let Some(table) = &self.table else {
            let row: Vec<[f32; 4]> = from.map(|[r, g, b, a]| [r * a, g * a, b * a, a]).collect();
            return self.display.premultiplied_rgba8(&row, out);
        };
        for ([r, g, b, a], o) in from.zip(out) {
            let a = a.clamp(0.0, 1.0);
            let q = |v: f32| (v.clamp(0.0, 1.0) * a * 255.0 + 0.5) as u8;
            let [r, g, b] = self.one(table, [r, g, b]);
            *o = [q(r), q(g), q(b), (a * 255.0 + 0.5) as u8];
        }
    }

    fn one(&self, table: &[[f32; 4]], c: [f32; 3]) -> [f32; 3] {
        let c = match self.light {
            Some((factor, power)) => c.map(|v| {
                let line = if self.display.encode_srgb { v } else { srgb_to_linear(v) };
                linear_to_srgb((line * factor).max(0.0).powf(power).min(1.0))
            }),
            None if self.display.encode_srgb => c.map(|v| linear_to_srgb(v.clamp(0.0, 1.0))),
            None => c,
        };
        let [r, g, b, out] = sample(table, c);
        match self.warning {
            Some((w, much, true)) if out > 0.5 => [(r, w[0]), (g, w[1]), (b, w[2])].map(|(v, w)| linear_to_srgb(mix(srgb_to_linear(v), srgb_to_linear(w), much))),
            Some((w, much, false)) if out > 0.5 => [mix(r, w[0], much), mix(g, w[1], much), mix(b, w[2], much)],
            _ => [r, g, b],
        }
    }
}

fn mix(a: f32, b: f32, t: f32) -> f32 {
    a + (b - a) * t
}

/// A table that changes nothing.
fn straight() -> Vec<[f32; 4]> {
    let at = |i: usize| i as f32 / (SIDE - 1) as f32;
    (0..SIDE * SIDE * SIDE).map(|i| [at(i % SIDE), at(i / SIDE % SIDE), at(i / (SIDE * SIDE)), 0.0]).collect()
}

/// The table between its cells.
fn sample(table: &[[f32; 4]], c: [f32; 3]) -> [f32; 4] {
    let place = c.map(|v| {
        let p = v.clamp(0.0, 1.0) * (SIDE - 1) as f32;
        let i = (p as usize).min(SIDE - 2);
        (i, p - i as f32)
    });
    let [(r, fr), (g, fg), (b, fb)] = place;
    let mut out = [0.0; 4];
    for corner in 0..8usize {
        let (x, y, z) = (corner & 1, corner >> 1 & 1, corner >> 2);
        let part = |on: usize, f: f32| if on == 1 { f } else { 1.0 - f };
        let weight = part(x, fr) * part(y, fg) * part(z, fb);
        let cell = table[(r + x) + (g + y) * SIDE + (b + z) * SIDE * SIDE];
        for (o, v) in out.iter_mut().zip(cell) {
            *o += v * weight;
        }
    }
    out
}
