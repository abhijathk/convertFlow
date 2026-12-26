//! Clone, heal, tone and blur strokes with a brush from the library. PhotoCraft gives those tools a round tip only, so
//! the tool works on a wider round tip and what it makes shows only where a stroke of the library's brush has paint.
use std::sync::Arc;

use photocraft_doc::{Document, LayerContent, LayerId};
use photocraft_engine::Session;
use photocraft_engine::brush_cmds::LiveStroke;
use photocraft_engine::paint::StrokePoint;
use photocraft_geom::Rect;
use photocraft_raster::Surface;
use serde_json::{Value, json};

type Res<T> = Result<T, String>;

/// The stroke of the library's brush, on a sheet of its own.
pub struct Tipped {
    cover: LiveStroke,
    sheet: LayerId,
    base: Arc<Document>,
    layer: LayerId,
    /// The picture as the finger sees it.
    pub doc: Arc<Document>,
    /// Everything that changed so far.
    area: Rect,
}

fn paint(doc: &Document, layer: LayerId) -> Option<&Surface> {
    match &doc.layer(layer)?.content {
        LayerContent::Raster(s) => Some(s),
        _ => None,
    }
}

/// How much wider than the brush the tool works, so that its round edge stays out of sight.
pub fn reach(session: &Session, brush: &Value) -> Res<f64> {
    let b = crate::brushes::whole(session, brush)?;
    let scatter = &b["scattering"];
    let far = if scatter["enabled"] == true { scatter["scatter"]["jitter"].as_f64().unwrap_or(1.0) } else { 0.0 };
    Ok((1.5 + far).min(6.0))
}

impl Tipped {
    /// `brush` names the brush as `paint.stroke` takes it.
    pub fn begin(session: &Session, brush: &Value, points: &Value) -> Res<Self> {
        let state = session.active().ok_or("no picture is open")?;
        let layer = state.active_layer.ok_or("no layer is picked")?;
        let base = state.doc.clone();
        paint(&base, layer).ok_or("need a pixel layer")?;
        let mut sheet = Session::new();
        let text = |e: photocraft_engine::EngineError| e.to_string();
        sheet.execute("file.new", json!({"width": base.size.width, "height": base.size.height, "background": "transparent"})).map_err(text)?;
        let mut start = json!({"brush": crate::brushes::whole(session, brush)?, "color": "#ffffff", "opacity": 1.0, "smoothing": 0.0, "points": points});
        for key in ["size", "zoom"] {
            if !brush[key].is_null() {
                start[key] = brush[key].clone();
            }
        }
        let cover = LiveStroke::begin_with(&sheet, "paint.stroke", &start).map_err(text)?;
        let id = sheet.active().and_then(|d| d.active_layer).ok_or("no sheet")?;
        let area = cover.initial_damage().union(&cover.bounds());
        Ok(Self { cover, sheet: id, doc: base.clone(), base, layer, area })
    }

    pub fn push(&mut self, points: &[StrokePoint]) -> Res<Rect> {
        let r = self.cover.push(points).map_err(|e| e.to_string())?;
        self.area = self.area.union(&r);
        Ok(r)
    }

    /// Shows in `area` what the tool made in `made`.
    pub fn show(&mut self, made: &Document, area: Rect) -> Res<Rect> {
        let area = area.intersect(&self.base.bounds());
        self.area = self.area.union(&area);
        if !area.is_empty() {
            let mixed = self.mixed(made, area)?;
            if let Some(LayerContent::Raster(s)) = Arc::make_mut(&mut self.doc).layer_mut(self.layer).map(|l| &mut l.content) {
                s.write_region(area, &mixed);
            }
        }
        Ok(area)
    }

    /// The first area to show, once the tool began too.
    pub fn first(&self) -> Rect {
        self.area
    }

    fn mixed(&self, made: &Document, area: Rect) -> Res<Vec<f32>> {
        let gone = "the layer is gone";
        let (old, new) = (paint(&self.base, self.layer).ok_or(gone)?, paint(made, self.layer).ok_or(gone)?);
        let cover = paint(&self.cover.doc, self.sheet).ok_or(gone)?;
        let n = old.channels();
        let mut out = old.read_region(area);
        let (new, cover, m) = (new.read_region(area), cover.read_region(area), cover.channels());
        for ((o, w), c) in out.chunks_exact_mut(n).zip(new.chunks_exact(n)).zip(cover.chunks_exact(m)) {
            let t = c[m - 1];
            if t <= 0.0 {
                continue;
            }
            let (a, b) = (o[n - 1] * (1.0 - t), w[n - 1] * t);
            let both = a + b;
            if both > 0.0 {
                for i in 0..n - 1 {
                    o[i] = (o[i] * a + w[i] * b) / both;
                }
            }
            o[n - 1] = both;
        }
        Ok(out)
    }

    /// The tool's stroke is in the picture: leaves of it only what the brush covers. It stays the same step.
    pub fn finish(mut self, session: &mut Session) -> Res<()> {
        let state = session.active_mut().ok_or("no picture is open")?;
        let made = state.doc.clone();
        self.doc = self.base.clone();
        // Row by row, so a large picture takes little memory.
        let reach = self.area;
        for top in (reach.y0..reach.y1).step_by(256) {
            self.show(&made, Rect::new(reach.x0, top, reach.x1, (top + 256).min(reach.y1)))?;
        }
        let content = self.doc.layer(self.layer).ok_or("the layer is gone")?.content.clone();
        if let Some(l) = Arc::make_mut(state.doc_mut()).layer_mut(self.layer) {
            l.content = content;
        }
        state.revision += 1;
        state.record_unknown_damage();
        Ok(())
    }
}
