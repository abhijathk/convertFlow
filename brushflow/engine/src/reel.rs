//! Pictures of a picture: its frames, its layers alone, and the files animations are made of.
use std::sync::Arc;

use crate::screen::Glass;
use photocraft_algo::quantize::{self, Dither, Forced, PaletteKind};
use photocraft_codecs::web::GifFrame;
use photocraft_doc::{Document, Layer, LayerId};
use photocraft_engine::{Session, video_cmds};
use serde_json::{Value, json};

type Res<T> = Result<T, String>;

fn ids(list: &Value) -> Vec<u64> {
    list.as_array().map(|a| a.iter().filter_map(Value::as_u64).collect()).unwrap_or_default()
}

/// Shows the layers in `show` and hides those in `hide`, whatever group they are in.
fn set_visible(doc: &mut Document, how: &Value) {
    for (key, on) in [("show", true), ("hide", false)] {
        for id in ids(&how[key]) {
            if let Some(l) = doc.layer_mut(LayerId(id)) {
                l.visible = on;
            }
        }
    }
}

/// `doc` as `how` asks for it: `show` and `hide` name layers, `only` the outer layers to leave, and `frame` is a
/// frame of the timeline.
pub fn view(doc: &Document, how: &Value) -> Document {
    let mut d = doc.clone();
    d.selection = None;
    if let Some(at) = how["frame"].as_u64() {
        video_cmds::store(&mut d);
        if let Some(t) = &mut d.timeline {
            t.current = at as usize;
            t.clamp();
        }
        video_cmds::sync(&mut d);
    }
    if how["only"].is_array() {
        let only = ids(&how["only"]);
        d.layers = d.layers.iter().filter(|l| only.contains(&l.id.0)).cloned().collect::<Vec<Layer>>().into();
    }
    set_visible(&mut d, how);
    d
}

/// Shows and hides layers of the open picture. This is no step of the history: it only turns to another frame.
pub fn turn(session: &mut Session, how: &Value) -> Res<Value> {
    let state = session.active_mut().ok_or("no picture is open")?;
    let (show, hide) = (ids(&how["show"]), ids(&how["hide"]));
    let is = |id: &u64, on: bool| state.doc.layer(LayerId(*id)).is_none_or(|l| l.visible == on);
    if show.iter().all(|i| is(i, true)) && hide.iter().all(|i| is(i, false)) {
        return Ok(json!(false));
    }
    set_visible(Arc::make_mut(state.doc_mut()), how);
    state.revision += 1;
    state.record_unknown_damage();
    Ok(json!(true))
}

/// `doc` as `how` asks for it in the screen's colours, fitted into `side`: premultiplied RGBA with its width and height.
fn pixels(doc: &Document, glass: Option<&Glass>, how: &Value) -> (Vec<u8>, u32, u32) {
    let side = how["side"].as_u64().unwrap_or(1080) as u32;
    let mut out = vec![0; side as usize * side as usize * 4];
    let (w, h) = still(doc, glass, how, side, &mut out);
    out.truncate((w * h * 4) as usize);
    (out, w, h)
}

/// What `how` asks for of the picture ([`view`]) fitted into `side` × `side`, as premultiplied RGBA.
pub fn still(doc: &Document, glass: Option<&Glass>, how: &Value, side: u32, out: &mut [u8]) -> (u32, u32) {
    crate::studio::thumbnail(&view(doc, how), glass, side, out)
}

/// A file of `doc`: an animated GIF of the `frames` of `how`, or a single picture.
#[cfg(not(target_arch = "wasm32"))]
pub fn make(doc: &Document, glass: Option<&Glass>, how: &Value) -> Res<Value> {
    if how["frames"].is_array() { gif(doc, glass, how) } else { file(doc, glass, how) }
}

/// One frame as a file: PNG, or JPEG on white paper.
fn file(doc: &Document, glass: Option<&Glass>, how: &Value) -> Res<Value> {
    let path = how["path"].as_str().ok_or("need `path`")?;
    let (px, w, h) = pixels(doc, glass, how);
    let bytes = if path.ends_with(".png") {
        let straight = px.as_chunks::<4>().0.iter().flat_map(|&[r, g, b, a]| {
            let whole = |v: u8| ((u32::from(v) * 255 + u32::from(a) / 2) / u32::from(a.max(1))).min(255) as u8;
            [whole(r), whole(g), whole(b), a]
        });
        photocraft_codecs::Image::from_u8(w, h, photocraft_codecs::ChannelLayout::Rgba, straight.collect())
            .and_then(|i| photocraft_codecs::encode(&i, photocraft_codecs::Format::Png, &Default::default()))
    } else {
        let rgb: Vec<u8> = px.as_chunks::<4>().0.iter().flat_map(|&[r, g, b, a]| [r, g, b].map(|v| v.saturating_add(255 - a))).collect();
        let quality = how["quality"].as_u64().unwrap_or(85).clamp(1, 100) as u8;
        photocraft_codecs::web::encode_jpeg_rgb8(w, h, &rgb, quality, false, false, None, None, None, None)
    };
    let bytes = bytes.map_err(|e| e.to_string())?;
    std::fs::write(path, &bytes).map_err(|e| e.to_string())?;
    Ok(json!({"width": w, "height": h, "bytes": bytes.len()}))
}

/// An animated GIF. Each of `frames` says what it shows, as for [`view`], and stays for its `cs` hundredths of a second.
fn gif(doc: &Document, glass: Option<&Glass>, how: &Value) -> Res<Value> {
    let mut made = Vec::new();
    let mut size = (0, 0);
    for f in how["frames"].as_array().ok_or("need `frames`")? {
        let mut f = f.clone();
        f["side"] = how["side"].clone();
        let (px, w, h) = pixels(doc, glass, &f);
        size = (w, h);
        made.push(gif_frame(&px, w as usize, f["cs"].as_u64().unwrap_or(8).clamp(2, 65535) as u16)?);
    }
    let bytes = photocraft_codecs::web::encode_gif_animated(size.0, size.1, &made, true).map_err(|e| e.to_string())?;
    std::fs::write(how["path"].as_str().ok_or("need `path`")?, &bytes).map_err(|e| e.to_string())?;
    Ok(json!({"frames": made.len(), "width": size.0, "height": size.1}))
}

/// A frame with a palette of its own. What is less than half there becomes see-through.
fn gif_frame(px: &[u8], width: usize, delay_cs: u16) -> Res<GifFrame> {
    let mut px: Vec<[f32; 4]> = px.as_chunks::<4>().0.iter().map(|&[r, g, b, a]| {
        let k = 1.0 / f32::from(a.max(1));
        [f32::from(r) * k, f32::from(g) * k, f32::from(b) * k, f32::from(a) / 255.0]
    }).collect();
    let clear = px.iter().any(|p| p[3] < 0.5);
    let seen: Vec<[f32; 4]> = px.iter().filter(|p| p[3] >= 0.5).map(|p| [p[0], p[1], p[2], 1.0]).collect();
    let from = if seen.is_empty() { &px } else { &seen };
    let mut palette = quantize::build_palette(from, PaletteKind::Adaptive, if clear { 255 } else { 256 }, Forced::None)?;
    let transparent = clear.then(|| {
        palette.truncate(255);
        palette.push([0; 3]);
        palette.len() - 1
    });
    let indices = quantize::quantize(&mut px, width, &palette, Dither::None, 1.0, transparent);
    Ok(GifFrame { indices, palette, transparent: transparent.map(|i| i as u8), delay_cs })
}
