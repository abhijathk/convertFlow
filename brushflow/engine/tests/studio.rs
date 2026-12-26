//! The object the app draws through, driven the way the app drives it.
use brushflow_engine::{Damage, Studio, render_page};
use photocraft_engine::paint::StrokePoint;
use serde_json::{Value, json};

const SIDE: u32 = 256;

fn new_picture(width: u32, height: u32) -> Studio {
    let mut s = Studio::new();
    s.command("file.new", json!({"width": width, "height": height})).unwrap();
    s.command("layer.new.layer", json!({})).unwrap();
    s.take_damage();
    s
}

fn page(s: &Studio) -> Vec<u8> {
    let mut out = vec![0; (SIDE * SIDE * 4) as usize];
    render_page(&s.shown().unwrap(), 1, 0, 0, SIDE, &mut out).unwrap();
    out
}

fn line(y: f64) -> Vec<StrokePoint> {
    (1..=20).map(|i| StrokePoint { time: f64::from(i) * 8.0, ..StrokePoint::without_pressure(20.0 + f64::from(i) * 8.0, y) }).collect()
}

fn draw(s: &mut Studio, command: &str, params: Value, points: &[StrokePoint]) {
    let (first, rest) = points.split_at(1);
    s.stroke_begin(command, params, first.to_vec()).unwrap();
    for batch in rest.chunks(3) {
        s.stroke_push(batch).unwrap();
    }
}

#[test]
fn lifting_the_finger_keeps_exactly_the_pixels_shown_while_drawing() {
    // Smoothing and scatter are where a preview and its commit most easily part ways.
    let brush = json!({"color": "#e0483e", "size": 24, "hardness": 0.6, "smoothing": 0.4, "brush": {"smoothing": {"catchUpOnEnd": true}}});
    for (command, params) in [("paint.stroke", brush.clone()), ("paint.stroke", json!({"color": "#2f7fc1", "size": 30, "erase": true}))] {
        let mut s = new_picture(256, 256);
        draw(&mut s, "paint.stroke", brush.clone(), &line(100.0));
        s.stroke_end().unwrap();
        let before = page(&s);
        draw(&mut s, command, params, &line(108.0));
        let live = page(&s);
        assert_ne!(live, before, "the stroke shows while it is drawn");
        s.stroke_end().unwrap();
        assert_eq!(page(&s), live, "{command}: the picture jumps when the finger lifts");
        s.command("edit.undo", json!({})).unwrap();
        assert_eq!(page(&s), before, "{command}: one undo takes back one stroke");
    }
}

#[test]
fn retouching_strokes_preview_and_commit_the_same_pixels() {
    for command in ["paint.smudge", "paint.blur", "paint.dodge", "paint.burn"] {
        let mut s = new_picture(256, 256);
        draw(&mut s, "paint.stroke", json!({"color": "#5b62b8", "size": 40}), &line(100.0));
        s.stroke_end().unwrap();
        let before = page(&s);
        draw(&mut s, command, json!({"size": 40, "smoothing": false}), &line(116.0));
        let live = page(&s);
        s.stroke_end().unwrap();
        assert_eq!(page(&s), live, "{command}");
        assert_ne!(live, before, "{command} changes the picture");
    }
}

#[test]
fn a_cancelled_stroke_leaves_no_trace() {
    let mut s = new_picture(256, 256);
    let (before, history) = (page(&s), s.inspect()["history"].clone());
    draw(&mut s, "paint.stroke", json!({"size": 40}), &line(100.0));
    s.stroke_cancel();
    assert_eq!(page(&s), before);
    assert_eq!(s.inspect()["history"], history);
}

#[test]
fn damage_covers_what_a_stroke_changed_and_no_more_than_needed() {
    let mut s = new_picture(2000, 2000);
    draw(&mut s, "paint.stroke", json!({"size": 20, "smoothing": 0.4, "brush": {"smoothing": {"catchUpOnEnd": true}}}), &line(100.0));
    s.stroke_end().unwrap();
    let Damage::Area(r) = s.take_damage() else { panic!("a stroke has known bounds") };
    // The far end is the finger's last position: with smoothing on, the line still catches up with it.
    assert!(r.x0 <= 28 && r.x1 >= 180 && r.y0 <= 92 && r.y1 >= 108, "{r:?}");
    assert!(r.width() < 1000 && r.height() < 1000, "{r:?}");
    assert_eq!(s.take_damage(), Damage::None);
    s.command("edit.undo", json!({})).unwrap();
    assert_ne!(s.take_damage(), Damage::None);
}

#[test]
fn a_saved_picture_opens_with_its_layers() {
    let dir = tempfile::tempdir().unwrap();
    let path = |n: &str| dir.path().join(n).to_string_lossy().into_owned();
    let mut s = new_picture(256, 256);
    draw(&mut s, "paint.stroke", json!({"color": "#6aa84f", "size": 40}), &line(100.0));
    s.stroke_end().unwrap();
    let before = page(&s);
    s.save(&path("a.pcraft")).unwrap();
    let bytes = s.save_bytes().unwrap();
    s.export(&path("a.psd"), "psd", &json!({})).unwrap();
    s.export(&path("a.png"), "png", &json!({})).unwrap();
    for (file, layers) in [("a.pcraft", 2), ("a.psd", 2), ("a.png", 1)] {
        s.open(&path(file), file).unwrap();
        assert_eq!(s.inspect()["layers"].as_array().unwrap().len(), layers, "{file}");
        assert_eq!(page(&s), before, "{file}");
    }
    s.open_bytes("b.pcraft", &bytes).unwrap();
    assert_eq!(page(&s), before, "from memory");
}

#[test]
fn an_export_can_be_smaller_without_changing_the_open_picture() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("a.png").to_string_lossy().into_owned();
    let mut s = new_picture(256, 256);
    draw(&mut s, "paint.stroke", json!({"color": "#6aa84f", "size": 40}), &line(100.0));
    s.stroke_end().unwrap();
    let before = page(&s);
    for how in [json!({"small": true, "contact": true}), json!({"srgb": true, "transparency": false, "profile": false})] {
        let mut how = how;
        how["width"] = json!(64);
        how["height"] = json!(32);
        s.export(&path, "png", &how).unwrap();
        assert_eq!(page(&s), before);
        let mut small = Studio::new();
        small.open(&path, "a.png").unwrap();
        let v = small.inspect();
        assert_eq!((v["width"].as_u64(), v["height"].as_u64()), (Some(64), Some(32)));
    }
}
