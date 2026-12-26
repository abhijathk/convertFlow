//! The curves PhotoCraft's own Freeform Pen and Curvature Pen make of what was drawn.

use photocraft_doc::Path;
use photocraft_doc::vector::Subpath;
use photocraft_engine::vector_cmds::path_json;
use photocraft_geom::Point;
use serde_json::Value;

fn points(params: &Value) -> Result<Vec<[f64; 2]>, String> {
    serde_json::from_value(params["points"].clone()).map_err(|e| e.to_string())
}

/// A path with few anchors along `points` that strays at most `tolerance` from them.
pub fn fitted(params: &Value) -> Result<Value, String> {
    let line = photocraft_vector::trace::fit_trace(&points(params)?, params["tolerance"].as_f64().unwrap_or(2.0), params["closed"] == true);
    Ok(path_json(&Path::new(line.into_iter().collect())))
}

/// A smooth path through `points`; those whose `corners` entry is true stay corners.
pub fn curved(params: &Value) -> Result<Value, String> {
    let corners: Vec<bool> = serde_json::from_value(params["corners"].clone()).unwrap_or_default();
    let closed = params["closed"] == true;
    let at = |p: [f64; 2]| Point::new(p[0], p[1]);
    let knots = photocraft_vector::edit::curvature_knots(&points(params)?, &corners, closed).into_iter().enumerate().map(|(i, [anchor, before, after])| {
        photocraft_doc::Knot { anchor: at(anchor), in_ctrl: at(before), out_ctrl: at(after), smooth: !corners.get(i).copied().unwrap_or(false) }
    });
    Ok(path_json(&Path::new(vec![Subpath { closed, knots: knots.collect(), op: Default::default() }])))
}

/// The library of custom shapes by group, each with its outline in a box of 100 × 100. The user's own come last.
pub fn shapes(session: &photocraft_engine::Session) -> Value {
    use photocraft_engine::presets::shapes::{all_groups, fit};
    let shape = |name: &str, path: &Path| serde_json::json!({"name": name, "path": path_json(&fit(path, [0.0, 0.0, 100.0, 100.0], true))});
    all_groups(session).iter().map(|g| serde_json::json!({"name": g.name, "shapes": g.items.iter().map(|i| shape(&i.name, &i.path)).collect::<Vec<_>>()})).collect()
}
