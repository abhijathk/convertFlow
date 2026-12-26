//! What a layer style panel shows and sends: the engine takes a style as a list of effects, but has no command that
//! reads one back in the same units.

use photocraft_doc::effects::{BevelStyle, BevelTechnique, FxPaint, GlowSource, GlowTechnique, Gradient, GradientInterpolation, GradientStyle, StrokePosition};
use photocraft_doc::{Color, Document, Effect, Effects, Layer};
use photocraft_engine::layer_style::{contour_param, effect_from_params, kind_of, overlay_effect};
use photocraft_engine::{Session, image_cmds};
use serde_json::{Value, json};

fn percent(v: f32) -> f32 {
    (v * 100.0).round()
}

fn hex(c: &Color) -> String {
    let [r, g, b, _] = c.to_rgba8();
    format!("#{r:02x}{g:02x}{b:02x}")
}

fn gradient(v: &mut Value, g: &Gradient, source: Option<&GradientInterpolation>) {
    let stops = source.map_or(&g.stops, |s| &s.stops);
    let clear = source.filter(|s| !s.opacity_stops.is_empty()).map_or(&g.opacity_stops, |s| &s.opacity_stops);
    v["stops"] = stops.iter().map(|(t, c)| json!([t, hex(c)])).collect();
    v["opacityStops"] = clear.iter().map(|(t, o)| json!([t, percent(*o)])).collect();
    v["method"] = json!(source.map_or("custom", |s| s.method.as_str()));
    v["smoothness"] = json!(source.map_or(100.0, |s| s.smoothness));
    v["style"] = json!(match g.style {
        GradientStyle::Linear => "linear",
        GradientStyle::Radial => "radial",
        GradientStyle::Angle => "angle",
        GradientStyle::Reflected => "reflected",
        GradientStyle::Diamond => "diamond",
        GradientStyle::ShapeBurst => "shapeburst",
    });
    v["reverse"] = json!(g.reverse);
    v["align"] = json!(g.align);
    v["offset"] = json!([g.offset.0, g.offset.1]);
}

/// The settings of `e` in the units of the `layer.layerStyle.<kind>` commands. `light` is the shared light's angle.
fn values(e: &Effect, light: f32) -> Value {
    let mut v = json!({});
    let common = |v: &mut Value, c: &photocraft_doc::effects::FxCommon| {
        v["blend"] = json!(c.blend.label());
        v["opacity"] = json!(percent(c.opacity));
    };
    match e {
        Effect::DropShadow(s) | Effect::InnerShadow(s) => {
            common(&mut v, &s.common);
            v["color"] = json!(hex(&s.color));
            v["angle"] = json!(if s.use_global_light { light } else { s.angle });
            v["useGlobalLight"] = json!(s.use_global_light);
            v["distance"] = json!(s.distance);
            v[if matches!(e, Effect::DropShadow(_)) { "spread" } else { "choke" }] = json!(percent(s.spread));
            v["size"] = json!(s.size);
            v["contour"] = contour_param(&s.contour);
            v["antiAlias"] = json!(s.anti_alias);
            v["noise"] = json!(percent(s.noise));
            v["knocksOut"] = json!(s.knocks_out);
        }
        Effect::OuterGlow(g) | Effect::InnerGlow(g) => {
            common(&mut v, &g.common);
            match &g.paint {
                FxPaint::Color(c) => v["color"] = json!(hex(c)),
                FxPaint::Gradient(paint) => gradient(&mut v, paint, None),
                FxPaint::Pattern { .. } => {}
            }
            v["technique"] = json!(if g.technique == GlowTechnique::Precise { "precise" } else { "softer" });
            v["source"] = json!(if g.source == GlowSource::Center { "center" } else { "edge" });
            v[if matches!(e, Effect::OuterGlow(_)) { "spread" } else { "choke" }] = json!(percent(g.spread));
            v["size"] = json!(g.size);
            v["range"] = json!(percent(g.range));
            v["jitter"] = json!(percent(g.jitter));
            v["contour"] = contour_param(&g.contour);
            v["antiAlias"] = json!(g.anti_alias);
            v["noise"] = json!(percent(g.noise));
        }
        Effect::Stroke(s) => {
            common(&mut v, &s.common);
            v["size"] = json!(s.size);
            v["position"] = json!(match s.position {
                StrokePosition::Inside => "inside",
                StrokePosition::Center => "center",
                StrokePosition::Outside => "outside",
            });
            v["overprint"] = json!(s.overprint);
            v["fillType"] = json!(match &s.paint {
                FxPaint::Color(c) => {
                    v["color"] = json!(hex(c));
                    "color"
                }
                FxPaint::Gradient(g) => {
                    gradient(&mut v, g, s.fill.interpolation.as_ref());
                    v["angle"] = json!(g.angle);
                    v["scale"] = json!(percent(g.scale));
                    "gradient"
                }
                FxPaint::Pattern { name, id, scale } => {
                    v["pattern"] = json!(if id.is_empty() { name } else { id });
                    v["patternName"] = json!(name);
                    v["patternScale"] = json!(percent(*scale));
                    "pattern"
                }
            });
            v["dither"] = json!(s.fill.dither);
            v["link"] = json!(s.fill.link);
        }
        Effect::ColorOverlay { common: c, color } => {
            common(&mut v, c);
            v["color"] = json!(hex(color));
        }
        Effect::GradientOverlay { common: c, gradient: g, dither, interpolation } => {
            common(&mut v, c);
            gradient(&mut v, g, interpolation.as_ref());
            v["angle"] = json!(g.angle);
            v["scale"] = json!(percent(g.scale));
            v["dither"] = json!(dither);
        }
        Effect::PatternOverlay { common: c, name, id, scale, angle, link, .. } => {
            common(&mut v, c);
            v["pattern"] = json!(if id.is_empty() { name } else { id });
            v["patternName"] = json!(name);
            v["scale"] = json!(percent(*scale));
            v["angle"] = json!(angle);
            v["link"] = json!(link);
        }
        Effect::Satin(s) => {
            common(&mut v, &s.common);
            v["color"] = json!(hex(&s.color));
            v["angle"] = json!(s.angle);
            v["distance"] = json!(s.distance);
            v["size"] = json!(s.size);
            v["invert"] = json!(s.invert);
            v["contour"] = contour_param(&s.contour);
            v["antiAlias"] = json!(s.anti_alias);
        }
        Effect::BevelEmboss(b) => {
            v = json!({
                "style": match b.style {
                    BevelStyle::OuterBevel => "outer",
                    BevelStyle::InnerBevel => "inner",
                    BevelStyle::Emboss => "emboss",
                    BevelStyle::PillowEmboss => "pillow",
                    BevelStyle::StrokeEmboss => "stroke",
                },
                "technique": match b.technique {
                    BevelTechnique::Smooth => "smooth",
                    BevelTechnique::ChiselHard => "chiselHard",
                    BevelTechnique::ChiselSoft => "chiselSoft",
                },
                "depth": percent(b.depth),
                "direction": if b.up { "up" } else { "down" },
                "size": b.size,
                "soften": b.soften,
                "angle": if b.use_global_light { light } else { b.angle },
                "altitude": b.altitude,
                "useGlobalLight": b.use_global_light,
                "glossContour": contour_param(&b.gloss_contour),
                "glossAntiAlias": b.gloss_anti_alias,
                "highlightBlend": b.highlight.blend.label(),
                "highlightColor": hex(&b.highlight_color),
                "highlightOpacity": percent(b.highlight.opacity),
                "shadowBlend": b.shadow.blend.label(),
                "shadowColor": hex(&b.shadow_color),
                "shadowOpacity": percent(b.shadow.opacity),
                "contour": b.contour.is_some(),
            });
            if let Some(c) = &b.contour {
                v["contourName"] = contour_param(&c.contour);
                v["contourRange"] = json!(percent(c.range));
                v["contourAntiAlias"] = json!(c.anti_alias);
            }
            if let Some(t) = &b.texture {
                v["texture"] = json!(if t.id.is_empty() { &t.name } else { &t.id });
                v["textureName"] = json!(t.name);
                v["textureScale"] = json!(percent(t.scale));
                v["textureDepth"] = json!(percent(t.depth));
                v["textureInvert"] = json!(t.invert);
                v["textureLink"] = json!(t.link);
            }
        }
    }
    v
}

/// The Blending Options in the form `layer.layerStyle.blendingOptions` takes.
fn blending(l: &Layer, doc: &Document) -> Value {
    use photocraft_color::ColorMode as M;
    let names: &[&str] = match doc.mode {
        M::Rgb | M::Indexed | M::Multichannel => &["Red", "Green", "Blue"],
        M::Cmyk => &["Cyan", "Magenta", "Yellow", "Black"],
        M::Lab => &["Lightness", "a", "b"],
        _ => &["Gray"],
    };
    let first = usize::from(names.len() == 1);
    let a = &l.advanced;
    json!({
        "blend": l.blend.label(),
        "opacity": percent(l.opacity),
        "fillOpacity": percent(l.fill_opacity),
        "channelNames": names,
        "channels": (0..names.len()).map(|i| l.excluded_channels & (1 << i) == 0).collect::<Vec<_>>(),
        "knockout": a.knockout.name(),
        "blendInteriorEffectsAsGroup": a.blend_interior,
        "blendClippedLayersAsGroup": a.blend_clipped,
        "transparencyShapesLayer": a.transparency_shapes,
        "layerMaskHidesEffects": a.layer_mask_hides_effects,
        "vectorMaskHidesEffects": a.vector_mask_hides_effects,
        "blendIf": (first..=names.len()).map(|i| {
            let [this, under] = l.blend_if.get(i);
            json!({"channel": i, "thisLayer": this.to_bytes(), "underlying": under.to_bytes()})
        }).collect::<Vec<_>>(),
    })
}

/// The style of the active layer: each effect with its settings and the engine's own record of it (`fx`), which goes
/// back with a change so that nothing the settings leave out is lost.
pub fn read(session: &Session) -> Option<Value> {
    let open = session.active()?;
    let l = open.doc.layer(open.active_layer?)?;
    let light = open.doc.global_light;
    Some(json!({
        "layer": l.id.0,
        "light": {"angle": light.angle, "altitude": light.altitude},
        "effects": l.effects.items.iter().map(|e| {
            json!({"kind": kind_of(e), "on": e.enabled(), "values": values(e, light.angle), "fx": e})
        }).collect::<Vec<_>>(),
        "blending": blending(l, &open.doc),
    }))
}

/// Entries of `layer.layerStyle.replace` with every size and distance at `scale` percent, as Scale Effects makes them,
/// and without a texture where its name is empty. The engine has no setting for either.
pub fn prepared(entries: &mut Value, scale: f64) -> Result<(), String> {
    for entry in entries.as_array_mut().into_iter().flatten() {
        let bare = entry["params"]["texture"] == "";
        if scale == 100.0 && !bare {
            continue;
        }
        let kind = entry["kind"].as_str().unwrap_or_default().to_owned();
        let mut fx = match entry.get("fx") {
            Some(fx) => {
                let mut fx: Effect = serde_json::from_value(fx.clone()).map_err(|e| e.to_string())?;
                overlay_effect(&mut fx, &entry["params"]);
                fx
            }
            None => effect_from_params(&kind, &entry["params"]).ok_or("unknown effect")?,
        };
        if bare && let Effect::BevelEmboss(b) = &mut fx {
            b.texture = None;
        }
        let mut all = Effects { items: vec![fx], ..Default::default() };
        image_cmds::scale_effects_rounded(&mut all, scale);
        // A stroke's pattern is looked up by the name in the settings.
        let params = match (&entry["params"]["pattern"], kind.as_str()) {
            (Value::String(p), "stroke") => json!({"fillType": entry["params"]["fillType"], "pattern": p}),
            _ => json!({}),
        };
        *entry = json!({"kind": kind, "params": params, "fx": all.items[0]});
    }
    Ok(())
}
