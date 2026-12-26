//! What a finger does to a warp, the pins of a puppet warp or the planes of a perspective warp, by PhotoCraft's own
//! rules. Nothing here touches the picture: the commands `edit.transform.warp`, `edit.puppetWarp` and
//! `edit.perspectiveWarp` do that.

use photocraft_algo::perspective::{Plane, Straighten, straighten, unify};
use photocraft_algo::puppet::{ITERATIONS, PuppetDensity, PuppetMesh, PuppetSolver, PuppetWarp, build_mesh};
use photocraft_algo::vanishing::{Edge, PlaneCheck, Scene, VpPlane};
use photocraft_doc::LayerContent;
use photocraft_engine::Session;
use photocraft_geom::warp::{Warp, WarpStyle};
use photocraft_geom::Rect;
use photocraft_raster::Surface;
use serde::Deserialize;
use serde_json::{Value, json};

fn read<T: for<'a> Deserialize<'a>>(v: &Value) -> Result<T, String> {
    T::deserialize(v).map_err(|e| e.to_string())
}

/// The warp in `params` after one change, with the mesh it shows and the place of its bend handle.
///
/// `drag` pulls the point `index` of the mesh, or the surface under `at`, `by` a distance; `bendTo` pulls the bend
/// handle there; `convert` makes a split point a corner, or smooth again; `free` lets a preset style go into its points.
pub fn warp(params: &Value) -> Result<Value, String> {
    let mut warp: Warp = read(&params["warp"])?;
    if warp.style == WarpStyle::Cylinder && warp.mesh.is_none() {
        // The one PhotoCraft's own menu starts with, unless its seven values say otherwise.
        let [left, top, right, bottom] = warp.bounds;
        let values = if warp.values.is_empty() { vec![left, bottom, right, top, 0.5, 0.5, 0.9] } else { warp.values.clone() };
        warp = Warp::cylinder(&values, warp.bounds).ok_or("These values make no cylinder")?;
    }
    if params["bendTo"].is_array() {
        warp.bend = warp.bend_for_handle(read(&params["bendTo"])?);
    }
    let drag = &params["drag"];
    let points = params["free"] == true || drag.is_object() || params["convert"].is_u64();
    if points && warp.mesh.is_none() {
        warp = Warp::custom(warp.to_mesh(1, 1), warp.bounds);
    }
    if points && warp.style != WarpStyle::Custom {
        warp = Warp::custom(warp.mesh.take().ok_or("the warp has no mesh")?, warp.bounds);
    }
    if drag.is_object() {
        let by: [f64; 2] = read(&drag["by"])?;
        let from = warp.mesh.clone().ok_or("the warp has no mesh")?;
        let mut to = from.clone();
        match drag["index"].as_u64().map(|i| i as usize) {
            Some(i) if i >= from.points.len() => return Err("there is no such point".into()),
            Some(i) => match warp.drag_handle(&from, i, by) {
                Some(turned) => to = turned,
                None => to.drag_point(&from.points, i, by),
            },
            None => {
                let (s, t) = from.param_at(read(&drag["at"])?);
                to.pull(&from.points, s, t, by);
            }
        }
        warp.mesh = Some(to);
    }
    if let Some(i) = params["convert"].as_u64() {
        warp = warp.with_converted_anchor(i as usize).ok_or("Only a point where a split line ends or crosses can change")?;
    }
    let mesh = warp.mesh.clone().unwrap_or_else(|| warp.to_mesh(1, 1));
    let corners: Vec<usize> = (0..mesh.points.len()).filter(|&i| warp.is_corner(i)).collect();
    let split: Vec<usize> = (0..mesh.points.len()).filter(|&i| mesh.is_split_point(i)).collect();
    Ok(json!({"warp": warp, "points": mesh.points, "across": mesh.nx(), "handle": warp.bend_handle(), "corners": corners, "split": split}))
}

/// Every plane's corners after joining those that belong together, and after setting them straight when asked to.
pub fn planes(params: &Value) -> Result<Value, String> {
    let mut planes: Vec<Plane> = read(&params["planes"])?;
    unify(&mut planes);
    if let Some(how) = params["straighten"].as_str() {
        straighten(&mut planes, Straighten::parse(how).ok_or("unknown way to straighten")?);
    }
    Ok(json!({"planes": planes}))
}

/// The planes of a perspective grid: those torn off another one are worked out, and each comes with the lengths of its
/// sides on the wall itself, 0 when it can't be one.
pub fn scene(params: &Value, width: u32, height: u32) -> Result<Value, String> {
    let list = params["planes"].as_array().ok_or("no planes")?;
    let corners = |p: &Value| read::<[[f64; 2]; 4]>(&p["corners"]).map(|corners| VpPlane { corners });
    let center = [f64::from(width) / 2.0, f64::from(height) / 2.0];
    let mut scene = Scene::new(corners(list.first().ok_or("no planes")?)?, center, None, f64::from(width.max(height)));
    for p in &list[1..] {
        if let Some(from) = p["from"].as_u64() {
            let edge = match p["edge"].as_str() {
                Some("top") => Edge::Top,
                Some("right") => Edge::Right,
                Some("bottom") => Edge::Bottom,
                _ => Edge::Left,
            };
            if from as usize >= scene.planes.len() {
                return Err("there is no such plane".into());
            }
            if scene.tear_off(from as usize, edge, p["angle"].as_f64().unwrap_or(90.0), p["depth"].as_f64().unwrap_or(1.0)).is_none() {
                return Err("No plane fits there".into());
            }
        } else {
            scene.planes.push(corners(p)?);
        }
    }
    let planes: Vec<Value> = (0..scene.planes.len())
        .map(|i| {
            let good = !matches!(scene.planes[i].check(center), PlaneCheck::Invalid);
            let sides = scene.frame(i).filter(|_| good).map_or([0.0; 2], |(_, w, h)| [w, h]);
            json!({"corners": scene.planes[i].corners, "sides": sides})
        })
        .collect();
    Ok(json!({"planes": planes}))
}

/// The layer a puppet warp works on, as it was before, and its mesh.
pub struct Puppet {
    source: Surface,
    bounds: Rect,
    meshed: Option<(PuppetDensity, f64)>,
    rest: PuppetMesh,
    deformed: Vec<[f64; 2]>,
    order: Vec<usize>,
}

impl Puppet {
    pub fn begin(session: &Session) -> Result<Self, String> {
        let state = session.active().ok_or("no document")?;
        let layer = state.active_layer.and_then(|id| state.doc.layer(id)).ok_or("Pick a layer first")?;
        let source = match &layer.content {
            LayerContent::Raster(s) => s.clone(),
            LayerContent::Smart(s) => s.cache.clone().ok_or("the smart object has no pixels")?,
            _ => return Err("Rasterize this layer first".into()),
        };
        let bounds = source.content_bounds();
        if bounds.is_empty() {
            return Err("This layer is empty".into());
        }
        Ok(Self { source, bounds, meshed: None, rest: PuppetMesh::default(), deformed: Vec::new(), order: Vec::new() })
    }

    /// The mesh as `params`' pins pull it.
    pub fn solve(&mut self, params: &Value) -> Result<Value, String> {
        let w: PuppetWarp = read(params)?;
        if self.meshed != Some((w.density, w.expansion)) {
            let mesh = build_mesh(&self.source, self.bounds, w.density, w.expansion);
            if mesh.tris.is_empty() {
                return Err("Nothing is left to bend at this density and expansion".into());
            }
            self.rest = mesh;
            self.meshed = Some((w.density, w.expansion));
        }
        let src: Vec<_> = w.pins.iter().map(|p| p.src).collect();
        let dst: Vec<_> = w.pins.iter().map(|p| p.dst).collect();
        let turns: Vec<_> = w.pins.iter().map(|p| p.rotate).collect();
        let fixed: Vec<_> = turns.iter().map(Option::is_some).collect();
        let depths: Vec<_> = w.pins.iter().map(|p| p.depth).collect();
        let solver = PuppetSolver::new(self.rest.clone(), &src, &fixed);
        self.deformed = if w.pins.is_empty() { self.rest.verts.clone() } else { solver.solve(&dst, &turns, w.mode, ITERATIONS, None).0 };
        self.order = solver.draw_order(&depths, &src);
        let mut edges: Vec<[usize; 2]> =
            self.rest.tris.iter().flat_map(|t| [[t[0], t[1]], [t[1], t[2]], [t[2], t[0]]]).map(|[a, b]| [a.min(b), a.max(b)]).collect();
        edges.sort_unstable();
        edges.dedup();
        // Tenths of a pixel are plenty for lines on a screen.
        let at = |v: f64| (v * 10.0).round() / 10.0;
        Ok(json!({
            "points": self.deformed.iter().flat_map(|p| p.map(at)).collect::<Vec<_>>(),
            "edges": edges.into_iter().flatten().collect::<Vec<_>>(),
        }))
    }

    /// Where the layer's part that now shows at `at` was at first, so that a pin can hold it. Null off the layer.
    pub fn rest(&self, params: &Value) -> Result<Value, String> {
        let p: [f64; 2] = read(&params["at"])?;
        for t in self.order.iter().rev().filter_map(|&i| self.rest.tris.get(i)) {
            let [a, b, c] = t.map(|i| self.deformed[i]);
            let whole = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
            if whole.abs() < 1e-12 {
                continue;
            }
            let v = ((p[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (p[1] - a[1])) / whole;
            let w = ((b[0] - a[0]) * (p[1] - a[1]) - (p[0] - a[0]) * (b[1] - a[1])) / whole;
            if v >= 0.0 && w >= 0.0 && v + w <= 1.0 {
                let [a, b, c] = t.map(|i| self.rest.verts[i]);
                return Ok(json!([0, 1].map(|k| a[k] * (1.0 - v - w) + b[k] * v + c[k] * w)));
            }
        }
        Ok(Value::Null)
    }
}
