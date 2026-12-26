//! A brush as its settings, trial strokes with it, and the library that outlives the app: brushes, patterns, gradients
//! and whatever else the engine lets a user keep.

use std::sync::Arc;

use photocraft_doc::Document;
use photocraft_engine::Session;
use photocraft_engine::brush_cmds::resolve_brush;
use photocraft_engine::presets::PresetsExt;
use photocraft_geom::Rect;
use photocraft_raster::Interrupt;
use serde_json::{Value, json};

/// The settings of the brush a stroke with `params` (`preset`, `brush` and so on) would use. A picture used as its tip
/// can be megabytes, so there is only `"picture"` where one stands.
pub fn settings(session: &Session, params: &Value) -> Result<Value, String> {
    let mut v = whole(session, params)?;
    for path in ["/tip", "/dualBrush/tip", "/texture/pattern"] {
        if let Some(at) = v.pointer_mut(path)
            && (at.get("sampled").is_some() || at.get("stored").is_some() || at.get("tile").is_some())
        {
            *at = json!("picture");
        }
    }
    Ok(v)
}

/// Puts the tip itself where a brush says `tipFrom`, the name of the brush whose tip it borrows ("" for the round one).
pub fn with_tips(session: &Session, params: &mut Value) -> Result<(), String> {
    for path in ["/brush", "/brush/dualBrush"] {
        let Some(at) = params.pointer_mut(path).and_then(Value::as_object_mut) else { continue };
        let Some(from) = at.remove("tipFrom") else { continue };
        let name = from.as_str().unwrap_or_default();
        let tip = if name.is_empty() {
            json!("round")
        } else {
            let lender = resolve_brush(session, &json!({"preset": name}), "brushflow.brush").map_err(|e| e.to_string())?;
            serde_json::to_value(&lender.tip).map_err(|e| e.to_string())?
        };
        at.insert("tip".into(), tip);
    }
    Ok(())
}

/// The same with every picture in it.
pub fn whole(session: &Session, params: &Value) -> Result<Value, String> {
    let mut params = params.clone();
    with_tips(session, &mut params)?;
    let brush = resolve_brush(session, &params, "brushflow.brush").map_err(|e| e.to_string())?;
    serde_json::to_value(&brush).map_err(|e| e.to_string())
}

/// A sheet for trying a brush out, apart from the open picture.
#[derive(Default)]
pub struct Pad(Option<Session>, Option<Photo>);

/// The picture as it was when a name was first given to it, for samples of what could be done to it.
struct Photo {
    name: String,
    doc: Arc<Document>,
}

impl Pad {
    /// Paints `strokes` (`points`, `color` and, when it differs, `size`) on an empty sheet with the brush of `params` and writes the sheet to
    /// `out` as premultiplied RGBA. With `commands` (`[[id, params], …]`) it shows what those make instead, with the
    /// patterns and layer styles of `session` at hand. `photo` puts the open picture on the sheet first; the same name
    /// gives the same picture again, whatever was done to it since.
    pub fn draw(&mut self, session: &Session, params: &Value, width: u32, height: u32, out: &mut [u8]) -> Result<(), String> {
        let pad = self.0.get_or_insert_with(Session::new);
        while !pad.documents().is_empty() {
            pad.close(0);
        }
        pad.execute("file.new", json!({"width": width, "height": height, "background": "transparent"})).map_err(|e| e.to_string())?;
        if let Some(name) = params["photo"].as_str() {
            if self.1.as_ref().is_none_or(|p| p.name != name) {
                self.1 = Some(Photo { name: name.into(), doc: session.active().ok_or("nothing is open")?.doc.clone() });
            }
            photo(&self.1.as_ref().ok_or("nothing is open")?.doc, pad, width, height)?;
        }
        if let Some(all) = params["commands"].as_array() {
            pad.patterns = session.patterns.clone();
            pad.presets_mut().styles = session.presets().styles.clone();
            for c in all {
                pad.execute(c[0].as_str().unwrap_or_default(), c[1].clone()).map_err(|e| e.to_string())?;
            }
        }
        let brush = if params["strokes"].is_null() { Value::Null } else { whole(session, params)? };
        for s in params["strokes"].as_array().into_iter().flatten() {
            let stroke = json!({"brush": brush, "points": s["points"], "color": s["color"], "size": s["size"], "seed": 7});
            pad.execute("paint.stroke", stroke).map_err(|e| e.to_string())?;
        }
        let doc = pad.active().ok_or("no sheet")?.doc.clone();
        // The engine draws at most a page at a time.
        let (w, h) = (width as i32, height as i32);
        for (top, left) in (0..h).step_by(512).flat_map(|y| (0..w).step_by(512).map(move |x| (y, x))) {
            let part = Rect::new(left, top, (left + 512).min(w), (top + 512).min(h));
            let page = photocraft_compose::viewport::render_page(&doc, part, 1, Interrupt::NONE)?;
            crate::studio::put_part(&page.px, part, width as usize, out);
        }
        Ok(())
    }
}

/// Puts a picture on the sheet: small, and cut from its middle to fill the sheet.
fn photo(doc: &Document, pad: &mut Session, width: u32, height: u32) -> Result<(), String> {
    let (w, h) = (f64::from(doc.size.width), f64::from(doc.size.height));
    let k = (f64::from(width) / w).max(f64::from(height) / h);
    let small = photocraft_compose::thumbnail(doc, (w.max(h) * k).ceil().clamp(1.0, 2048.0) as u32);
    let (tw, th) = (width.min(small.width), height.min(small.height));
    let (left, top) = ((small.width - tw) / 2, (small.height - th) / 2);
    let mut px = Vec::with_capacity((tw * th * 4) as usize);
    for y in top..top + th {
        let from = ((y * small.width + left) * 4) as usize;
        px.extend(small.pixels[from..from + tw as usize * 4].iter().map(|v| f32::from(*v) / 255.0));
    }
    let sheet = pad.active_mut().ok_or("no sheet")?;
    let layer = sheet.active_layer.ok_or("no layer")?;
    match Arc::make_mut(sheet.doc_mut()).layer_mut(layer).map(|l| &mut l.content) {
        Some(photocraft_doc::LayerContent::Raster(s)) => s.write_region(Rect::new(0, 0, tw as i32, th as i32), &px),
        _ => return Err("no paint layer".into()),
    }
    Ok(())
}

#[cfg(not(target_arch = "wasm32"))]
pub use library::Library;

#[cfg(not(target_arch = "wasm32"))]
mod library {
    use photocraft_engine::Session;
    use photocraft_engine::prefs::SavedPrefsExt;
    use photocraft_engine::preset_store::{DirBackend, PresetStoreExt, open};
    use std::path::PathBuf;

    /// The folder the user's own brushes and presets are kept in.
    pub struct Library {
        file: PathBuf,
        kept: String,
    }

    impl Library {
        /// Reads the library of an earlier day into `session`. Returns what could not be read.
        pub fn open(session: &mut Session, dir: &str) -> Result<(Self, Vec<String>), String> {
            let dir = PathBuf::from(dir);
            std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
            let file = dir.join("presets.json");
            let mut warnings = Vec::new();
            if let Ok(text) = std::fs::read_to_string(&file)
                && let Err(e) = session.load_prefs_json(&text)
            {
                warnings.push(e);
            }
            warnings.extend(session.attach_preset_store(open(Box::new(DirBackend::new(dir)))));
            let kept = session.prefs_to_json();
            Ok((Self { file, kept }, warnings))
        }

        /// Writes what changed.
        pub fn keep(&mut self, session: &mut Session) -> Result<(), String> {
            session.sync_preset_store();
            let now = session.prefs_to_json();
            if now != self.kept {
                photocraft_format::atomic_write(&self.file, now.as_bytes()).map_err(|e| e.to_string())?;
                self.kept = now;
            }
            Ok(())
        }
    }
}
