//! Fluid Warp while the finger pushes the paint: the field of PhotoCraft's Liquify and a copy of the picture that shows it.

use photocraft_algo::liquify::{LiquifyField, LiquifyStroke, ProxyImage, auto_cell};
use photocraft_doc::{Document, LayerContent, LayerId};
use photocraft_geom::Rect;
use photocraft_raster::Surface;
use serde_json::{Value, json};
use std::sync::Arc;

pub struct Fluid {
    layer: LayerId,
    source: Surface,
    field: LiquifyField,
    cell: f64,
    strokes: Vec<LiquifyStroke>,
    shown: Arc<Document>,
    /// The picture without the other layers and with them.
    alone: bool,
    whole: Arc<Document>,
    /// Shows the picture as it was.
    off: bool,
    scratch: Vec<[f32; 4]>,
}

fn at(p: &Value) -> Option<[f64; 2]> {
    Some([p[0].as_f64()?, p[1].as_f64()?])
}

impl Fluid {
    pub fn begin(doc: &Arc<Document>, layer: Option<LayerId>) -> Result<Self, String> {
        let layer = layer.ok_or("pick a layer first")?;
        let source = match doc.layer(layer).map(|l| &l.content) {
            Some(LayerContent::Raster(s)) => s.clone(),
            _ => return Err("Fluid Warp works on a layer with paint on it".into()),
        };
        let bounds = doc.bounds();
        let cell = auto_cell(bounds);
        Ok(Self {
            layer,
            source,
            field: LiquifyField::new(bounds, cell),
            cell,
            strokes: Vec::new(),
            shown: doc.clone(),
            alone: false,
            whole: doc.clone(),
            off: false,
            scratch: Vec::new(),
        })
    }

    pub fn doc(&self) -> &Arc<Document> {
        if self.off { &self.whole } else { &self.shown }
    }

    /// Everything `filter.liquify` needs to make the same of the real layer.
    pub fn params(&self) -> Value {
        json!({"strokes": self.strokes, "meshSize": self.cell, "layer": self.layer.0})
    }

    pub fn command(&mut self, params: &Value) -> Result<Value, String> {
        let changed = match params["do"].as_str().unwrap_or_default() {
            "down" => {
                let stroke: LiquifyStroke = serde_json::from_value(params["stroke"].clone()).map_err(|e| e.to_string())?;
                stroke.validate()?;
                let [x, y] = stroke.points.first().and_then(|p| Some([*p.first()?, *p.get(1)?])).ok_or("a stroke starts at a point")?;
                let r = self.field.stroke_begin(&stroke, [x, y, 1.0]);
                self.strokes.push(stroke);
                r
            }
            "move" => {
                let stroke = self.strokes.last_mut().ok_or("no stroke is open")?;
                let mut r = Rect::EMPTY;
                for p in params["points"].as_array().into_iter().flatten() {
                    let (Some([x, y]), Some(last)) = (at(p), stroke.points.last()) else { continue };
                    let from = [last[0], last[1], 1.0];
                    let ms = p[2].as_f64().unwrap_or(16.0).max(0.0);
                    r = r.union(&self.field.stroke_segment_live(stroke, from, [x, y, 1.0], ms));
                    stroke.points.push(vec![x, y, 1.0, ms]);
                }
                r
            }
            // A stroke that acts on everything: rebuild, freeze all, thaw all, turn the frozen part round.
            "all" => {
                let stroke: LiquifyStroke = serde_json::from_value(params["stroke"].clone()).map_err(|e| e.to_string())?;
                let r = self.field.apply_stroke(&stroke);
                self.strokes.push(stroke);
                r
            }
            "undo" => {
                self.strokes.pop();
                self.replay();
                self.whole.bounds()
            }
            "load" => {
                let strokes: Vec<LiquifyStroke> = serde_json::from_value(params["strokes"].clone()).map_err(|_| "this file holds no mesh")?;
                strokes.iter().try_for_each(LiquifyStroke::validate)?;
                self.strokes = strokes;
                self.replay();
                self.whole.bounds()
            }
            "look" => {
                self.off = params["off"] == true;
                self.alone = params["alone"] == true;
                self.redraw_all();
                self.whole.bounds()
            }
            other => return Err(format!("unknown step `{other}`")),
        };
        self.redraw(changed);
        let r = changed.intersect(&self.whole.bounds());
        Ok(json!({"area": [r.x0, r.y0, r.x1.max(r.x0), r.y1.max(r.y0)], "strokes": self.strokes.len()}))
    }

    fn replay(&mut self) {
        self.field = LiquifyField::from_strokes(self.whole.bounds(), self.cell, &self.strokes);
        self.redraw_all();
    }

    fn redraw_all(&mut self) {
        let mut doc = (*self.whole).clone();
        if self.alone {
            let kept: Vec<_> = doc.layer(self.layer).cloned().into_iter().map(|mut l| { l.visible = true; l.clipped = false; l }).collect();
            doc.layers = kept.into();
        }
        self.shown = Arc::new(doc);
        self.redraw(self.whole.bounds());
    }

    /// Puts the warped pixels of `area` into the copy that is shown, in pieces small enough to read at once.
    fn redraw(&mut self, area: Rect) {
        let format = self.source.format();
        let (n, alpha) = (format.channels(), format.alpha);
        let area = area.intersect(&self.field.bounds);
        if area.is_empty() {
            return;
        }
        let doc = Arc::make_mut(&mut self.shown);
        let Some(LayerContent::Raster(target)) = doc.layer_mut(self.layer).map(|l| &mut l.content) else { return };
        if !(n == 4 && alpha || n == 3 && !alpha) {
            // Other colour modes have no quick way.
            *target = photocraft_algo::liquify::apply_liquify(&self.source, &self.field);
            return;
        }
        const SIDE: i32 = 512;
        for (y, x) in (area.y0..area.y1).step_by(SIDE as usize).flat_map(|y| (area.x0..area.x1).step_by(SIDE as usize).map(move |x| (y, x))) {
            let part = Rect::new(x, y, (x + SIDE).min(area.x1), (y + SIDE).min(area.y1));
            let mut px = vec![[0.0f32; 4]; part.width() as usize * part.height() as usize];
            let done = ProxyImage::render_full_resolution_mapped(&self.source, &self.field, part, part, &mut px, &mut self.scratch, |from, to| {
                for (s, d) in from.iter().zip(to) {
                    let a = if s[3] > 0.0 { s[3] } else { 1.0 };
                    *d = [s[0] / a, s[1] / a, s[2] / a, s[3]];
                }
            });
            if done {
                let flat: Vec<f32> = px.iter().flat_map(|p| p[..n].iter().copied()).collect();
                target.write_region(part, &flat);
            }
        }
    }

    /// The places of a grid's crossings after the warp, `columns` + 1 in a row, and how frozen each is.
    pub fn grid(&self, params: &Value) -> Value {
        let b = self.field.bounds;
        let columns = params["columns"].as_u64().unwrap_or(32).clamp(2, 256) as i32;
        let step = f64::from(b.width()) / f64::from(columns);
        let rows = (f64::from(b.height()) / step).round().max(1.0) as i32;
        let down = f64::from(b.height()) / f64::from(rows);
        let mut places = Vec::new();
        let mut frozen = Vec::new();
        let round = |v: f64| (v * 100.0).round() / 100.0;
        for (j, i) in (0..=rows).flat_map(|j| (0..=columns).map(move |i| (j, i))) {
            let (x, y) = (f64::from(b.x0) + f64::from(i) * step, f64::from(b.y0) + f64::from(j) * down);
            let d = self.field.sample(x, y);
            // The field says where each pixel comes from, so the paint itself moved the other way.
            places.extend([round(x - d[0]), round(y - d[1])]);
            frozen.push(round(f64::from(self.field.freeze_at(x, y))));
        }
        json!({"columns": columns, "rows": rows, "places": places, "frozen": frozen})
    }
}
