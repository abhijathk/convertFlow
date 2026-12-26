//! The object the app draws through, driven the way the app drives it.
use brushflow_engine::{Damage, Studio, render_page, render_part, render_seen};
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

#[test]
fn small_views_and_parts_of_pages_equal_the_engines_own() {
    let mut s = new_picture(700, 420);
    draw(&mut s, "paint.stroke", json!({"color": "#5b62b8", "size": 60, "hardness": 0.3, "opacity": 0.7}), &line(100.0));
    s.stroke_end().unwrap();
    s.command("layer.new.layer", json!({})).unwrap();
    draw(&mut s, "paint.stroke", json!({"color": "#e0483e", "size": 31}), &line(118.0));
    s.stroke_end().unwrap();
    let doc = s.shown().unwrap();
    for factor in [2, 4] {
        for (x, y) in [(0, 0), (1, 0)] {
            let mut ours = vec![0; (SIDE * SIDE * 4) as usize];
            render_page(&doc, factor, x, y, SIDE, &mut ours).unwrap();
            let span = (SIDE * factor) as i32;
            let source = photocraft_geom::Rect::new(x * span, y * span, (x + 1) * span, (y + 1) * span).intersect(&doc.bounds());
            if source.is_empty() {
                continue;
            }
            let engine = photocraft_compose::viewport::render_page(&doc, source, factor, photocraft_raster::Interrupt::NONE).unwrap();
            for (i, [r, g, b, a]) in engine.px.iter().enumerate() {
                let w = engine.rect.width() as usize;
                let at = (i / w * SIDE as usize + i % w) * 4;
                for (c, v) in [r * a, g * a, b * a, *a].into_iter().enumerate() {
                    assert!((f32::from(ours[at + c]) - v * 255.0).abs() <= 1.0, "1/{factor}, page {x} {y}, cell {i}, channel {c}: {} and {}", ours[at + c], v * 255.0);
                }
            }
            let mut pieces = vec![0; ours.len()];
            for part in [(0, 0, 40, 70), (40, 0, 256, 70), (0, 70, 131, 256), (131, 70, 256, 256)] {
                render_part(&doc, factor, x, y, SIDE, photocraft_geom::Rect::new(part.0, part.1, part.2, part.3), &mut pieces).unwrap();
            }
            assert!(pieces == ours, "a page drawn in pieces is the same page");
        }
    }
}

#[test]
fn guides_and_the_zero_point_are_reported() {
    let mut s = new_picture(400, 200);
    s.command("view.newGuide", json!({"orientation": "vertical", "position": "50%"})).unwrap();
    s.command("view.newGuide", json!({"orientation": "horizontal", "position": 12.5, "color": "#dc6bb0"})).unwrap();
    s.command("view.setRulerOrigin", json!({"x": 200, "y": 100})).unwrap();
    let v = s.inspect();
    assert_eq!(v["guides"]["vertical"][0]["at"], 200.0);
    assert_eq!(v["guides"]["horizontal"][0]["at"], 12.5);
    assert_eq!(v["guides"]["horizontal"][0]["colour"], "#dc6bb0");
    assert_eq!(v["zero"], json!([200.0, 100.0]));
}

#[test]
fn several_guides_are_one_step_and_a_layout_can_be_tried_first() {
    let mut s = new_picture(400, 200);
    let steps = s.inspect()["history"].as_array().unwrap().len();
    s.command("brushflow.addGuides", json!({"label": "Repeat Guide", "vertical": [100, 200, 300], "color": "#45b3b6"})).unwrap();
    s.command("brushflow.addGuides", json!({"label": "Mirror Guide", "vertical": [300, 350]})).unwrap();
    let v = s.inspect();
    assert_eq!(v["guides"]["vertical"].as_array().unwrap().len(), 4);
    assert_eq!(v["history"].as_array().unwrap().len(), steps + 2);
    s.command("edit.undo", json!({})).unwrap();
    s.command("edit.undo", json!({})).unwrap();
    assert_eq!(s.inspect()["guides"]["vertical"], json!([]));
    let layout = json!({"columns": 4, "gutter": 20, "margin": 30});
    let tried = s.command("brushflow.guideLayout", layout.clone()).unwrap();
    assert_eq!(s.inspect()["guides"]["vertical"], json!([]));
    s.command("view.newGuideLayout", layout).unwrap();
    let placed: Vec<Value> = s.inspect()["guides"]["vertical"].as_array().unwrap().iter().map(|g| g["at"].clone()).collect();
    assert_eq!(tried["vertical"], json!(placed));
}

/// The first cell of the open picture as the screen gets it.
fn on_screen(s: &Studio) -> [u8; 4] {
    let mut page = vec![0; 16 * 16 * 4];
    let doc = s.shown().unwrap();
    render_seen(&doc, s.glass().as_deref(), None, 1, 0, 0, 16, photocraft_geom::Rect::new(0, 0, 16, 16), &mut page).unwrap();
    page[..4].try_into().unwrap()
}

#[test]
fn the_screen_shows_colours_as_the_profile_means_them() {
    let mut s = Studio::new();
    let run = |s: &mut Studio, id: &str, p: serde_json::Value| s.command(id, p).unwrap_or_else(|e| panic!("{id}: {e}"));
    run(&mut s, "file.new", json!({"width": 16, "height": 16}));
    run(&mut s, "edit.fill", json!({"color": "#40c060"}));
    let plain = on_screen(&s);
    assert_eq!(plain, [0x40, 0xc0, 0x60, 255]);
    s.take_damage();

    // The same numbers mean a stronger green in Adobe RGB. Converted, the numbers change and the look stays.
    run(&mut s, "edit.assignProfile", json!({"profile": "adobeRgb"}));
    assert_ne!(s.take_damage(), Damage::None);
    let strong = on_screen(&s);
    assert!(strong[0] < plain[0], "{strong:?}");
    run(&mut s, "edit.assignProfile", json!({"profile": "srgb"}));
    run(&mut s, "edit.convertToProfile", json!({"profile": "adobeRgb"}));
    let kept = on_screen(&s);
    assert!((0..3).all(|i| kept[i].abs_diff(plain[i]) <= 2), "{kept:?}");
    run(&mut s, "edit.convertToProfile", json!({"profile": "srgb"}));

    // Linear light is shown as light, not as its numbers.
    run(&mut s, "image.mode.bits32", json!({}));
    let light = on_screen(&s);
    assert!((0..3).all(|i| light[i].abs_diff(plain[i]) <= 2), "{light:?}");
}

#[test]
fn colours_that_cannot_be_printed_are_marked() {
    let mut s = Studio::new();
    s.command("file.new", json!({"width": 16, "height": 16})).unwrap();
    s.command("edit.fill", json!({"color": "#00ff20"})).unwrap();
    s.take_damage();
    s.command("view.gamutWarning", json!({"on": true})).unwrap();
    assert_eq!(s.take_damage(), Damage::All);
    assert_eq!(s.inspect()["gamutWarning"], true);
    let marked = on_screen(&s);
    assert!(marked[0].abs_diff(marked[1]) < 40, "the warning is grey: {marked:?}");
    s.command("edit.fill", json!({"color": "#808080"})).unwrap();
    s.command("view.gamutWarning", json!({"on": false})).unwrap();
    s.command("view.proofColors", json!({"on": true})).unwrap();
    assert_ne!(on_screen(&s)[3], 0);
    s.command("view.proofColors", json!({"on": false})).unwrap();
    assert!(s.glass().is_none());
}

#[test]
fn what_is_selected_can_be_seen() {
    let mut s = new_picture(64, 64);
    s.command("select.rect", json!({"x": 8, "y": 16, "width": 20, "height": 10})).unwrap();
    let mut out = vec![0; 32 * 32];
    assert!(brushflow_engine::selection_page(&s.committed().unwrap(), 2, 0, 0, 32, &mut out));
    for (i, v) in out.iter().enumerate() {
        let (x, y) = (i % 32 * 2, i / 32 * 2);
        assert_eq!(*v == 255, (8..28).contains(&x) && (16..26).contains(&y), "{x}, {y}");
    }
}
