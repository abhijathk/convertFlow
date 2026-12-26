//! What the picture looks like while channels, the quick mask or a layer mask are shown: tints over the picture, one
//! channel as a grey picture, colour channels switched off, and spot inks printed over it. After PhotoCraft's own
//! canvas (`ui-egui`, `channel_view.rs`, MIT or Apache 2.0), which is tied to its desktop window.

use photocraft_color::PixelFormat;
use photocraft_compose::multichannel;
use photocraft_doc::{AlphaChannel, ColorMode, Document};
use photocraft_engine::channel_cmds::{ChannelView, color_count};
use photocraft_engine::mask_view_cmds::MaskViewMode;
use photocraft_geom::Rect;
use photocraft_raster::{Surface, from_rgba, to_rgba};

/// The eyes of the Channels panel and how a layer mask is tinted.
#[derive(Clone, PartialEq)]
pub struct Eyes {
    pub view: ChannelView,
    pub mask: [f32; 3],
    pub mask_opacity: f32,
    /// One colour channel in its own colour, not grey.
    pub in_color: bool,
    pub sheer: Option<Sheer>,
}

/// How a selection being refined shows on the picture.
#[derive(Clone, PartialEq)]
pub struct Sheer {
    pub how: Look,
    pub strength: f32,
    /// Shows this instead of the picture's own selection.
    pub instead: Option<Kept>,
    /// Shows only the band along the edge, this many pixels to both sides.
    pub edge: Option<f64>,
}

/// The selection as it was; one is itself only.
#[derive(Clone)]
pub struct Kept(pub std::sync::Arc<Surface>);

impl PartialEq for Kept {
    fn eq(&self, other: &Self) -> bool {
        std::sync::Arc::ptr_eq(&self.0, &other.0)
    }
}

#[derive(Clone, Copy, PartialEq)]
pub enum Look {
    /// What is left out is tinted red.
    Red,
    Black,
    White,
    /// White is selected and black is not.
    Mask,
    /// Only what is selected.
    Alone,
}

impl Look {
    pub fn named(name: &str) -> Option<Self> {
        Some(match name {
            "red" => Self::Red,
            "black" => Self::Black,
            "white" => Self::White,
            "mask" => Self::Mask,
            "alone" => Self::Alone,
            _ => return None,
        })
    }
}

/// `px` as `sheer` shows the selection over it.
fn veil(doc: &Document, sheer: &Sheer, r: Rect, factor: u32, px: &mut [[f32; 4]]) {
    let Some(s) = sheer.instead.as_ref().map(|k| &*k.0).or(doc.selection.as_ref()) else { return };
    let values = match sheer.edge {
        None => sample(s, r, factor),
        Some(radius) => {
            // The band of a page needs what lies around the page.
            let reach = (radius / f64::from(factor)).round().max(1.0) as i32;
            let wide = r.inflate(reach * factor as i32);
            let all = sample(s, wide, factor);
            let (w, h) = (wide.width().div_ceil(factor) as usize, wide.height().div_ceil(factor) as usize);
            let [grown, shrunk] = [true, false].map(|grow| photocraft_algo::matting::morph(&all, w, h, reach as usize, grow));
            let (cw, ch) = (r.width().div_ceil(factor) as usize, r.height().div_ceil(factor) as usize);
            let from = |x: usize, y: usize| (y + reach as usize) * w + x + reach as usize;
            (0..ch).flat_map(|y| (0..cw).map(move |x| (x, y))).map(|(x, y)| grown[from(x, y)] - shrunk[from(x, y)]).collect()
        }
    };
    let color = match sheer.how {
        Look::Red => [1.0, 0.25, 0.2, 1.0],
        Look::Black => [0.0, 0.0, 0.0, 1.0],
        Look::White => [1.0; 4],
        Look::Mask | Look::Alone => [0.0; 4],
    };
    for (o, v) in px.iter_mut().zip(values) {
        let v = v.clamp(0.0, 1.0);
        if sheer.how == Look::Mask {
            *o = [v, v, v, 1.0];
            continue;
        }
        let a = (1.0 - v) * sheer.strength;
        for (o, c) in o.iter_mut().zip(color) {
            *o = c * a + *o * (1.0 - a);
        }
    }
}

/// The first channel of `s` in the cells of `r`.
fn sample(s: &Surface, r: Rect, factor: u32) -> Vec<f32> {
    let (w, h) = (r.width().div_ceil(factor), r.height().div_ceil(factor));
    let mut out = Vec::with_capacity((w * h) as usize);
    let mut row = vec![0.0f32; w as usize];
    for y in 0..h {
        s.sample_row_strided(r.y0 + (y * factor) as i32, r.x0, factor as i32, 0, &mut row);
        out.extend_from_slice(&row);
    }
    out
}

/// The document's own inks on white paper in the cells of `r`.
fn inks(doc: &Document, r: Rect, factor: u32) -> Vec<[f32; 4]> {
    let format = PixelFormat { alpha: false, ..doc.pixel_format() };
    let mut out = Vec::new();
    let mut row = Vec::new();
    let mut top = r.y0;
    while top < r.y1 {
        let band = Rect::new(r.x0, top, r.x1, (top + 32 * factor as i32).min(r.y1));
        let drawn = photocraft_compose::composite_to_surface(doc, band, format, Some([1.0; 3]));
        for y in (band.y0..band.y1).step_by(factor as usize) {
            drawn.read_region_into(Rect::new(r.x0, y, r.x1, y + 1), &mut row);
            out.extend(row.chunks_exact(4).step_by(factor as usize).map(|p| [p[0], p[1], p[2], p[3]]));
        }
        top = band.y1;
    }
    out
}

fn tint(out: &mut [[f32; 4]], values: &[f32], [r, g, b]: [f32; 3], coverage: impl Fn(f32) -> f32) {
    for (o, v) in out.iter_mut().zip(values) {
        let a = coverage(v.clamp(0.0, 1.0)).clamp(0.0, 1.0);
        for (o, c) in o.iter_mut().zip([r, g, b, 1.0]) {
            *o = c * a + *o * (1.0 - a);
        }
    }
}

/// Changes `px`, the premultiplied picture in the cells of `r`, into what `eyes` show.
pub fn look(doc: &Document, eyes: &Eyes, r: Rect, factor: u32, px: &mut [[f32; 4]]) {
    if let Some(s) = &eyes.sheer {
        return veil(doc, s, r, factor, px);
    }
    let v = &eyes.view;
    if v.is_plain(doc) {
        return;
    }
    let grey = |s: &Surface, px: &mut [[f32; 4]]| {
        for (o, g) in px.iter_mut().zip(sample(s, r, factor)) {
            *o = [g, g, g, 1.0];
        }
    };
    let mask = v.shown_layer_mask(doc);
    if let Some((m, MaskViewMode::Gray)) = mask {
        return grey(&m.surface, px);
    }
    let colors = color_count(doc);
    let seen: Vec<usize> = (0..colors).filter(|k| v.color_visible(*k)).collect();
    let mut over: Vec<&AlphaChannel> = Vec::new();
    let mut spots: Vec<&AlphaChannel> = Vec::new();
    for (i, c) in doc.channels.iter().enumerate().filter(|(i, _)| v.alpha_shown(*i)) {
        if !seen.is_empty() && multichannel::is_overprint_spot(doc, i) { spots.push(c) } else { over.push(c) }
    }
    let mut quick = doc.quick_mask.as_ref().filter(|_| !v.quick_mask_hidden);
    let mut rubylith = mask.map(|(m, _)| m);

    if seen.is_empty() && colors > 0 {
        // With no colour left, one channel is the picture and several are tints on white paper.
        if over.len() + usize::from(quick.is_some()) + usize::from(rubylith.is_some()) == 1 {
            let only = over.pop().or_else(|| quick.take()).map(|c| &c.surface).or_else(|| rubylith.take().map(|m| &m.surface));
            if let Some(s) = only {
                grey(s, px);
            }
        } else {
            px.fill([1.0; 4]);
        }
    } else if seen.len() < colors {
        let format = doc.pixel_format();
        let cmyk = format.mode == ColorMode::Cmyk;
        let native = cmyk.then(|| inks(doc, r, factor));
        let space = photocraft_compose::cmyk_space(doc);
        photocraft_color::convert::with_cmyk_space(space.as_ref(), || {
            for (i, o) in px.iter_mut().enumerate() {
                let on_paper = [o[0] + 1.0 - o[3], o[1] + 1.0 - o[3], o[2] + 1.0 - o[3], 1.0];
                let mut n: Vec<f32> = match native.as_ref().and_then(|all| all.get(i)) {
                    Some(inks) => inks.iter().copied().chain(format.alpha.then_some(1.0)).collect(),
                    None => from_rgba(&format, on_paper).to_vec(),
                };
                if let [one] = seen[..]
                    && !eyes.in_color
                {
                    let g = if cmyk { 1.0 - n[one] } else { n[one] };
                    *o = [g, g, g, 1.0];
                    continue;
                }
                for (k, x) in n[..colors].iter_mut().enumerate().filter(|(k, _)| !v.color_visible(*k)) {
                    *x = if format.mode == ColorMode::Lab && (k > 0 || eyes.in_color) { 0.5 } else { 0.0 };
                }
                let c = to_rgba(&format, &n);
                *o = [c[0], c[1], c[2], 1.0];
            }
        });
    }

    if !spots.is_empty() {
        let gain = multichannel::spot_dot_gain();
        let space = multichannel::InkSpace::of(doc);
        for c in spots {
            space.ink(c).apply_with_gain(px, sample(&c.surface, r, factor).into_iter(), gain);
        }
    }
    for c in over {
        let (color, opacity) = c.spot.map_or((c.color, c.opacity), |(ink, solidity)| (ink, 0.5 + 0.5 * solidity));
        tint(px, &sample(&c.surface, r, factor), color.to_rgb(), |x| c.saved_overlay_coverage(x) * opacity);
    }
    if let Some(q) = quick {
        tint(px, &sample(&q.surface, r, factor), q.color.to_rgb(), |x| q.overlay_coverage(x) * q.opacity);
    }
    if let Some(m) = rubylith {
        tint(px, &sample(&m.surface, r, factor), eyes.mask, |x| (1.0 - x) * eyes.mask_opacity);
    }
}
