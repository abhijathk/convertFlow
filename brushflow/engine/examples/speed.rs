//! How long the engine takes for what the app does while a finger paints: `speed <picture> [brush size]`.
//! Prints the milliseconds for one 256 px page at each zoom step, and for a stroke pushed one screen frame at a time.

use std::time::Instant;

use brushflow_engine::{Damage, Studio, render_page, render_part};
use photocraft_engine::paint::StrokePoint;
use serde_json::json;

const SIDE: u32 = 256;

fn main() {
    let mut args = std::env::args().skip(1);
    let path = args.next().expect("a picture");
    let size: f64 = args.next().map_or(100.0, |s| s.parse().expect("a brush size"));
    let mut s = Studio::new();
    let t = Instant::now();
    s.open(&path, "picture.png").unwrap();
    println!("open: {:.0} ms", t.elapsed().as_secs_f64() * 1e3);
    let doc = s.shown().unwrap();
    let mut out = vec![0; (SIDE * SIDE * 4) as usize];
    for factor in [1, 2, 4, 8] {
        let t = Instant::now();
        let (w, h) = (doc.size.width.div_ceil(SIDE * factor), doc.size.height.div_ceil(SIDE * factor));
        for y in 0..h {
            for x in 0..w {
                render_page(&doc, factor, x as i32, y as i32, SIDE, &mut out).unwrap();
            }
        }
        println!("1/{factor}: {:.2} ms a page, {} pages", t.elapsed().as_secs_f64() * 1e3 / f64::from(w * h), w * h);
    }
    s.command("layer.new.layer", json!({})).unwrap();
    s.take_damage();
    let at = |i: u32| StrokePoint { time: f64::from(i) * 4.0, ..StrokePoint::without_pressure(300.0 + f64::from(i) * 8.0, 900.0 + 200.0 * (f64::from(i) / 20.0).sin()) };
    let mut frames = Vec::new();
    s.stroke_begin("paint.stroke", json!({"color": "#e0483e", "size": size, "hardness": 0.8, "smoothing": 0.4}), vec![at(0)]).unwrap();
    for f in 0..60 {
        let t = Instant::now();
        let points: Vec<_> = (1..=4).map(|i| at(f * 4 + i)).collect();
        let damage = s.stroke_push(&points).unwrap();
        let pushed = t.elapsed();
        let doc = s.shown().unwrap();
        let mut pages = 0;
        if let Damage::Area(r) = damage {
            let k = (SIDE * 2) as i32;
            for y in r.y0.div_euclid(k)..=(r.y1 - 1).div_euclid(k) {
                for x in r.x0.div_euclid(k)..=(r.x1 - 1).div_euclid(k) {
                    let side = SIDE as i32;
                    let part = photocraft_geom::Rect::new(r.x0 / 2 - x * side, r.y0 / 2 - y * side, r.x1.div_euclid(2) + 1 - x * side, r.y1.div_euclid(2) + 1 - y * side);
                    render_part(&doc, 2, x, y, SIDE, part, &mut out).unwrap();
                    pages += 1;
                }
            }
        }
        frames.push((t.elapsed().as_secs_f64() * 1e3, pushed.as_secs_f64() * 1e3, pages));
    }
    let t = Instant::now();
    s.stroke_end().unwrap();
    let end = t.elapsed().as_secs_f64() * 1e3;
    frames.sort_by(|a, b| a.0.total_cmp(&b.0));
    let (m, w) = (frames[30], frames[57]);
    println!("stroke, {size} px: median frame {:.1} ms (paint {:.1}, {} pages), slow frame {:.1} ms, lifting {end:.0} ms", m.0, m.1, m.2, w.0);
}
