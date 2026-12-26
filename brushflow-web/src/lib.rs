//! The brushFlow engine's `Studio` for the browser.
//!
//! Plain data in and out: JSON text, flat number arrays and RGBA bytes. The engine itself is used unchanged.

use brushflow_engine::{Damage, Studio, render_page};
use photocraft_doc::{BlendMode, Document, LayerId};
use photocraft_engine::paint::StrokePoint;
use photocraft_geom::Rect;
use serde_json::{Value, json};
use wasm_bindgen::prelude::*;

/// Numbers per point in a stroke array: x, y, pressure (below 0 when there is none), tilt x, tilt y, time.
const STRIDE: usize = 6;

fn err(e: impl std::fmt::Display) -> JsError {
    JsError::new(&e.to_string())
}

fn parse(json: &str) -> Result<Value, JsError> {
    if json.trim().is_empty() { Ok(json!({})) } else { serde_json::from_str(json).map_err(err) }
}

fn points(flat: &[f64]) -> Vec<StrokePoint> {
    flat.chunks_exact(STRIDE)
        .map(|p| {
            let mut s = if p[2] < 0.0 { StrokePoint::without_pressure(p[0], p[1]) } else { StrokePoint::new(p[0], p[1], p[2] as f32) };
            s.tilt_x = p[3] as f32;
            s.tilt_y = p[4] as f32;
            s.time = p[5];
            s
        })
        .collect()
}

/// [kind, x0, y0, x1, y1]: kind 0 nothing, 1 an area, 2 everything.
fn damage(d: Damage) -> Vec<i32> {
    match d {
        Damage::None => vec![0, 0, 0, 0, 0],
        Damage::Area(r) => vec![1, r.x0, r.y0, r.x1, r.y1],
        Damage::All => vec![2, 0, 0, 0, 0],
    }
}

fn unpremultiplied_to_premultiplied(from: &[u8], w: u32, h: u32) -> Vec<u8> {
    let mut out = Vec::with_capacity(8 + from.len());
    out.extend_from_slice(&w.to_le_bytes());
    out.extend_from_slice(&h.to_le_bytes());
    for p in from.chunks_exact(4) {
        let a = u32::from(p[3]);
        let q = |v: u8| ((u32::from(v) * a + 127) / 255) as u8;
        out.extend_from_slice(&[q(p[0]), q(p[1]), q(p[2]), p[3]]);
    }
    out
}

#[wasm_bindgen]
pub struct WebStudio {
    studio: Studio,
    warnings: String,
}

#[wasm_bindgen]
impl WebStudio {
    #[wasm_bindgen(constructor)]
    pub fn new() -> WebStudio {
        WebStudio { studio: Studio::new(), warnings: "[]".into() }
    }

    /// Run one engine command, such as `file.new` or `edit.undo`. Returns the engine's answer as JSON.
    pub fn command(&mut self, id: &str, params: &str) -> Result<String, JsError> {
        Ok(self.studio.command(id, parse(params)?).map_err(err)?.to_string())
    }

    /// The open picture: layers, history, selection and so on, as JSON.
    pub fn inspect(&self) -> String {
        self.studio.inspect().to_string()
    }

    /// Every engine command with its label, menu, parameters and whether it can run now.
    pub fn commands(&self) -> String {
        self.studio.commands().to_string()
    }

    pub fn open_bytes(&mut self, name: &str, bytes: &[u8]) -> Result<String, JsError> {
        Ok(self.studio.open_bytes(name, bytes).map_err(err)?.to_string())
    }

    pub fn save_bytes(&self) -> Result<Vec<u8>, JsError> {
        self.studio.save_bytes().map_err(err)
    }

    /// A copy in `format` (`png`, `jpg`, `psd`, …). What it could not keep is in `last_warnings`.
    pub fn export_bytes(&mut self, format: &str, quality: Option<u8>) -> Result<Vec<u8>, JsError> {
        let (bytes, warnings) = self.studio.export_bytes(format, quality).map_err(err)?;
        self.warnings = json!(warnings).to_string();
        Ok(bytes)
    }

    pub fn last_warnings(&self) -> String {
        self.warnings.clone()
    }

    pub fn stroke_begin(&mut self, command: &str, params: &str, pts: &[f64]) -> Result<Vec<i32>, JsError> {
        Ok(damage(self.studio.stroke_begin(command, parse(params)?, points(pts)).map_err(err)?))
    }

    pub fn stroke_push(&mut self, pts: &[f64]) -> Result<Vec<i32>, JsError> {
        Ok(damage(self.studio.stroke_push(&points(pts)).map_err(err)?))
    }

    pub fn stroke_end(&mut self) -> Result<String, JsError> {
        Ok(self.studio.stroke_end().map_err(err)?.to_string())
    }

    pub fn stroke_cancel(&mut self) {
        self.studio.stroke_cancel();
    }

    pub fn take_damage(&mut self) -> Vec<i32> {
        damage(self.studio.take_damage())
    }

    /// [width, height] of the open picture, or empty.
    pub fn size(&self) -> Vec<i32> {
        self.studio.committed().map_or(Vec::new(), |d| {
            let b = d.bounds();
            vec![b.width() as i32, b.height() as i32]
        })
    }

    /// One square page of the picture as shown (with the stroke being drawn), premultiplied RGBA.
    pub fn render_page(&self, factor: u32, px: i32, py: i32, side: u32) -> Result<Vec<u8>, JsError> {
        let mut out = vec![0; (side * side * 4) as usize];
        if let Some(doc) = self.studio.shown() {
            render_page(&doc, factor.max(1), px, py, side, &mut out).map_err(err)?;
        }
        Ok(out)
    }

    /// The selection outline on one page: 1 where it runs. Empty when nothing is selected.
    pub fn selection_page(&self, factor: u32, px: i32, py: i32, side: u32) -> Vec<u8> {
        self.studio.committed().map_or(Vec::new(), |doc| selection_outline(&doc, factor.max(1), px, py, side))
    }

    /// The whole picture fitted into `side`: 8 bytes of width and height, then premultiplied RGBA.
    pub fn thumbnail(&self, side: u32) -> Vec<u8> {
        self.studio.shown().map_or(Vec::new(), |doc| {
            let image = photocraft_compose::thumbnail(&doc, side);
            unpremultiplied_to_premultiplied(&image.pixels, image.width, image.height)
        })
    }

    /// One layer alone, fitted into `side`, in the same form as `thumbnail`.
    pub fn layer_thumbnail(&self, layer: u64, side: u32) -> Result<Vec<u8>, JsError> {
        let doc = self.studio.shown().ok_or_else(|| err("no picture is open"))?;
        let mut alone = (*doc).clone();
        alone.selection = None;
        let mut kept = doc.layer(LayerId(layer)).ok_or_else(|| err("no such layer"))?.clone();
        kept.visible = true;
        kept.clipped = false;
        kept.opacity = 1.0;
        kept.blend = BlendMode::Normal;
        alone.layers = vec![kept].into();
        let image = photocraft_compose::thumbnail(&alone, side);
        Ok(unpremultiplied_to_premultiplied(&image.pixels, image.width, image.height))
    }

    /// The colour at one picture pixel, as 0..1 RGBA, or empty outside it.
    pub fn colour_at(&self, x: i32, y: i32) -> Vec<f32> {
        let Some(doc) = self.studio.committed() else { return Vec::new() };
        let one = Rect::new(x, y, x + 1, y + 1);
        if !doc.bounds().contains_rect(&one) {
            return Vec::new();
        }
        photocraft_compose::render(&doc, one).get(x, y).to_vec()
    }
}

impl Default for WebStudio {
    fn default() -> Self {
        Self::new()
    }
}

fn selection_outline(doc: &Document, factor: u32, px: i32, py: i32, side: u32) -> Vec<u8> {
    let Some(selection) = &doc.selection else { return Vec::new() };
    let n = side as usize;
    let mut out = vec![0u8; n * n];
    let span = side as i32 * factor as i32;
    let source = Rect::new(px * span, py * span, (px + 1) * span, (py + 1) * span).intersect(&doc.bounds());
    if source.is_empty() {
        return out;
    }
    let k = factor as i32;
    let cells = n + 1;
    let (x0, y0) = (source.x0 - k, source.y0 - k);
    let bounds = doc.bounds();
    let mut inside = vec![false; cells * cells];
    let mut row = Vec::new();
    for cy in 0..cells {
        let y = y0 + cy as i32 * k;
        if y < bounds.y0 || y >= bounds.y1 {
            continue;
        }
        let line = Rect::new(x0.max(bounds.x0), y, (x0 + cells as i32 * k).min(bounds.x1), y + 1);
        if line.is_empty() {
            continue;
        }
        selection.read_region_into(line, &mut row);
        for cx in 0..cells {
            let x = x0 + cx as i32 * k;
            if x >= line.x0 && x < line.x1 {
                inside[cy * cells + cx] = row.get((x - line.x0) as usize).is_some_and(|v| *v >= 0.5);
            }
        }
    }
    for y in 0..n {
        for x in 0..n {
            let here = inside[(y + 1) * cells + x + 1];
            if here != inside[(y + 1) * cells + x] || here != inside[y * cells + x + 1] {
                out[y * n + x] = 1;
            }
        }
    }
    out
}
