//! Entry points for `app.brushflow.engine.NativeEngine` in Kotlin.
//!
//! Text results are JSON objects, `{"ok": …}` or `{"error": "…"}`. A panic in the engine comes back as an error too:
//! it must not cross into the Java virtual machine.

use photocraft_geom::Rect;
use std::panic::{AssertUnwindSafe, catch_unwind};
use std::collections::BTreeMap;
use std::sync::atomic::{AtomicI64, Ordering};
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};

use jni::JNIEnv;
use jni::objects::{JByteArray, JClass, JDoubleArray, JString};
use jni::sys::{jboolean, jbyteArray, jint, jintArray, jlong, jstring};
use photocraft_engine::paint::StrokePoint;
use serde_json::{Value, json};

use crate::studio::{self, Damage, Studio};

/// Numbers per point in the arrays Kotlin sends: x, y, pressure (negative: none), tilt x, tilt y, rotation, time in ms.
const POINT: usize = 7;

type Shared = Arc<Mutex<Studio>>;

/// The open sessions by handle. A call that is still at work when its session is closed keeps it alive until it is done,
/// and one that comes later finds nothing.
static OPEN: Mutex<BTreeMap<jlong, Shared>> = Mutex::new(BTreeMap::new());

/// Handles are never used twice.
static NEXT: AtomicI64 = AtomicI64::new(1);

fn sessions() -> MutexGuard<'static, BTreeMap<jlong, Shared>> {
    OPEN.lock().unwrap_or_else(PoisonError::into_inner)
}

fn guarded<T>(f: impl FnOnce() -> Result<T, String>) -> Result<T, String> {
    catch_unwind(AssertUnwindSafe(f)).unwrap_or_else(|_| Err("the engine stopped unexpectedly on this action".into()))
}

fn with<T>(handle: jlong, f: impl FnOnce(&mut Studio) -> Result<T, String>) -> Result<T, String> {
    guarded(|| {
        let shared = sessions().get(&handle).cloned().ok_or("the engine is closed")?;
        // A panic mid-command leaves the session usable: commands swap in a whole new document when they succeed.
        let mut studio = shared.lock().unwrap_or_else(PoisonError::into_inner);
        f(&mut studio)
    })
}

fn reply(env: &mut JNIEnv, result: Result<Value, String>) -> jstring {
    let out = match result {
        Ok(v) => json!({"ok": v}),
        Err(e) => json!({"error": e}),
    };
    env.new_string(out.to_string()).map_or(std::ptr::null_mut(), JString::into_raw)
}

fn string(env: &mut JNIEnv, s: &JString) -> Result<String, String> {
    env.get_string(s).map(Into::into).map_err(|e| e.to_string())
}

fn object(env: &mut JNIEnv, s: &JString) -> Result<Value, String> {
    let s = string(env, s)?;
    if s.is_empty() { Ok(json!({})) } else { serde_json::from_str(&s).map_err(|e| e.to_string()) }
}

fn points(env: &mut JNIEnv, a: &JDoubleArray) -> Result<Vec<StrokePoint>, String> {
    let n = env.get_array_length(a).map_err(|e| e.to_string())?;
    let mut v = vec![0.0; n as usize];
    env.get_double_array_region(a, 0, &mut v).map_err(|e| e.to_string())?;
    Ok(v.as_chunks::<POINT>().0.iter().map(|&[x, y, pressure, tilt_x, tilt_y, rotation, time]| {
        let mut p = if pressure < 0.0 { StrokePoint::without_pressure(x, y) } else { StrokePoint::new(x, y, pressure as f32) };
        (p.tilt_x, p.tilt_y, p.rotation, p.time) = (tilt_x as f32, tilt_y as f32, rotation as f32, time);
        p
    }).collect())
}

/// `[0]`: nothing to draw again, `[1, x0, y0, x1, y1]`: an area, `[2]`: everything, null: an error.
fn damage(env: &mut JNIEnv, d: Result<Damage, String>) -> jintArray {
    let v: Vec<jint> = match d {
        Ok(Damage::None) => vec![0],
        Ok(Damage::Area(r)) => vec![1, r.x0, r.y0, r.x1, r.y1],
        Ok(Damage::All) => vec![2],
        Err(_) => return std::ptr::null_mut(),
    };
    let Ok(out) = env.new_int_array(v.len() as jint) else { return std::ptr::null_mut() };
    if env.set_int_array_region(&out, 0, &v).is_err() { std::ptr::null_mut() } else { out.into_raw() }
}

fn put(env: &mut JNIEnv, out: &JByteArray, bytes: &[u8]) -> bool {
    // SAFETY: `u8` and `jbyte` have the same size and alignment, and every bit pattern is valid in both.
    let signed = unsafe { std::slice::from_raw_parts(bytes.as_ptr().cast::<i8>(), bytes.len()) };
    env.set_byte_array_region(out, 0, signed).is_ok()
}

fn sized(env: &mut JNIEnv, out: &JByteArray) -> usize {
    env.get_array_length(out).map_or(0, |n| n as usize)
}

macro_rules! export {
    ($(fn $name:ident($env:ident $(, $arg:ident: $ty:ty)*) $(-> $ret:ty)? $body:block)*) => {$(
        // SAFETY: the symbol name is the one the Java virtual machine looks up for this native method, and no other
        // function in the library has it.
        #[unsafe(no_mangle)]
        pub extern "system" fn $name<'l>(mut $env: JNIEnv<'l>, _class: JClass<'l> $(, $arg: $ty)*) $(-> $ret)? {
            #[allow(unused_mut)]
            let mut $env = &mut $env;
            $body
        }
    )*};
}

export! {
    fn Java_app_brushflow_engine_NativeEngine_create(_env) -> jlong {
        guarded(|| {
            let studio = Arc::new(Mutex::new(Studio::new()));
            let handle = NEXT.fetch_add(1, Ordering::Relaxed);
            sessions().insert(handle, studio);
            Ok(handle)
        }).unwrap_or(0)
    }

    fn Java_app_brushflow_engine_NativeEngine_destroy(_env, handle: jlong) {
        let closed = sessions().remove(&handle);
        let _ = guarded(|| { drop(closed); Ok(()) });
    }

    fn Java_app_brushflow_engine_NativeEngine_command(env, handle: jlong, id: JString<'l>, params: JString<'l>) -> jstring {
        let input = string(env, &id).and_then(|id| Ok((id, object(env, &params)?)));
        let r = input.and_then(|(id, p)| with(handle, |s| s.command(&id, p)));
        reply(env, r)
    }

    fn Java_app_brushflow_engine_NativeEngine_inspect(env, handle: jlong) -> jstring {
        let r = with(handle, |s| Ok(s.inspect()));
        reply(env, r)
    }

    fn Java_app_brushflow_engine_NativeEngine_commands(env, handle: jlong) -> jstring {
        let r = with(handle, |s| Ok(s.commands()));
        reply(env, r)
    }

    fn Java_app_brushflow_engine_NativeEngine_open(env, handle: jlong, path: JString<'l>, name: JString<'l>) -> jstring {
        let input = string(env, &path).and_then(|p| Ok((p, string(env, &name)?)));
        let r = input.and_then(|(p, n)| with(handle, |s| s.open(&p, &n)));
        reply(env, r)
    }

    fn Java_app_brushflow_engine_NativeEngine_closeAll(_env, handle: jlong) {
        let _ = with(handle, |s| { s.close_all(); Ok(()) });
    }

    fn Java_app_brushflow_engine_NativeEngine_save(env, handle: jlong, path: JString<'l>) -> jstring {
        let r = string(env, &path).and_then(|p| with(handle, |s| s.save(&p)));
        reply(env, r)
    }

    fn Java_app_brushflow_engine_NativeEngine_export(env, handle: jlong, path: JString<'l>, format: JString<'l>, how: JString<'l>) -> jstring {
        let input = string(env, &path).and_then(|p| Ok((p, string(env, &format)?, object(env, &how)?)));
        let r = input.and_then(|(p, f, how)| with(handle, |s| s.export(&p, &f, &how)));
        reply(env, r)
    }

    fn Java_app_brushflow_engine_NativeEngine_strokeBegin(env, handle: jlong, command: JString<'l>, params: JString<'l>, at: JDoubleArray<'l>) -> jstring {
        let input = string(env, &command).and_then(|c| Ok((c, object(env, &params)?, points(env, &at)?)));
        let r = input.and_then(|(c, p, at)| with(handle, |s| s.stroke_begin(&c, p, at)));
        let r = r.map(|d| match d {
            Damage::None => json!([0]),
            Damage::Area(r) => json!([1, r.x0, r.y0, r.x1, r.y1]),
            Damage::All => json!([2]),
        });
        reply(env, r)
    }

    fn Java_app_brushflow_engine_NativeEngine_strokePush(env, handle: jlong, at: JDoubleArray<'l>) -> jintArray {
        let r = points(env, &at).and_then(|at| with(handle, |s| s.stroke_push(&at)));
        damage(env, r)
    }

    fn Java_app_brushflow_engine_NativeEngine_strokeEnd(env, handle: jlong) -> jstring {
        let r = with(handle, Studio::stroke_end);
        reply(env, r)
    }

    fn Java_app_brushflow_engine_NativeEngine_strokeCancel(_env, handle: jlong) {
        let _ = with(handle, |s| { s.stroke_cancel(); Ok(()) });
    }

    fn Java_app_brushflow_engine_NativeEngine_takeDamage(env, handle: jlong) -> jintArray {
        let r = with(handle, |s| Ok(s.take_damage()));
        damage(env, r)
    }

    fn Java_app_brushflow_engine_NativeEngine_renderPage(env, handle: jlong, factor: jint, px: jint, py: jint, side: jint, x0: jint, y0: jint, x1: jint, y1: jint, out: JByteArray<'l>) -> jboolean {
        let Ok(mut bytes) = env.convert_byte_array(&out) else { return 0 };
        let done = with(handle, |s| Ok((s.shown(), s.glass(), s.eyes()))).and_then(|(doc, glass, eyes)| guarded(|| {
            let doc = doc.ok_or("no picture is open")?;
            studio::render_seen(&doc, glass.as_deref(), eyes.as_ref(), factor as u32, px, py, side as u32, Rect::new(x0, y0, x1, y1), &mut bytes)?;
            Ok(bytes)
        }));
        done.is_ok_and(|b| put(env, &out, &b)).into()
    }

    fn Java_app_brushflow_engine_NativeEngine_selectionPage(env, handle: jlong, factor: jint, px: jint, py: jint, side: jint, out: JByteArray<'l>) -> jboolean {
        let done = with(handle, |s| Ok(s.committed())).and_then(|doc| guarded(|| {
            let doc = doc.ok_or("no picture is open")?;
            let mut bytes = vec![0; (side * side) as usize];
            Ok(studio::selection_page(&doc, factor as u32, px, py, side as u32, &mut bytes).then_some(bytes))
        }));
        done.ok().flatten().is_some_and(|b| put(env, &out, &b)).into()
    }

    fn Java_app_brushflow_engine_NativeEngine_thumbnail(env, handle: jlong, layer: jlong, side: jint, out: JByteArray<'l>) -> jint {
        let size = sized(env, &out);
        let done = with(handle, |s| Ok((s.committed(), s.glass()))).and_then(|(doc, glass)| guarded(|| {
            let doc = doc.ok_or("no picture is open")?;
            let mut bytes = vec![0; size];
            let (w, h) = match u64::try_from(layer) {
                Ok(id) => studio::layer_thumbnail(&doc, id, side as u32, &mut bytes)?,
                // Below -1 stand the layers' masks.
                Err(_) if layer < -1 => studio::mask_thumbnail(&doc, (-1 - layer) as u64, side as u32, &mut bytes)?,
                Err(_) => studio::thumbnail(&doc, glass.as_deref(), side as u32, &mut bytes),
            };
            Ok((w, h, bytes))
        }));
        // Width in the high half, height in the low half; 0 for no picture.
        done.ok().filter(|(_, _, b)| put(env, &out, b)).map_or(0, |(w, h, _)| ((w << 16) | h) as jint)
    }

    fn Java_app_brushflow_engine_NativeEngine_still(env, handle: jlong, how: JString<'l>, side: jint, out: JByteArray<'l>) -> jint {
        let size = sized(env, &out);
        let done = object(env, &how).and_then(|how| {
            let (doc, glass) = with(handle, |s| Ok((s.committed(), s.glass())))?;
            let doc = doc.ok_or("no picture is open")?;
            guarded(|| {
                let mut bytes = vec![0; size];
                let (w, h) = crate::reel::still(&doc, glass.as_deref(), &how, side as u32, &mut bytes);
                Ok((w, h, bytes))
            })
        });
        done.ok().filter(|(_, _, b)| put(env, &out, b)).map_or(0, |(w, h, _)| ((w << 16) | h) as jint)
    }

    fn Java_app_brushflow_engine_NativeEngine_make(env, handle: jlong, how: JString<'l>) -> jstring {
        let done = object(env, &how).and_then(|how| {
            let (doc, glass) = with(handle, |s| Ok((s.committed(), s.glass())))?;
            guarded(|| crate::reel::make(&*doc.ok_or("no picture is open")?, glass.as_deref(), &how))
        });
        reply(env, done)
    }

    fn Java_app_brushflow_engine_NativeEngine_pad(env, handle: jlong, params: JString<'l>, width: jint, height: jint, out: JByteArray<'l>) -> jstring {
        let done = string(env, &params).and_then(|p| serde_json::from_str(&p).map_err(|e| e.to_string())).and_then(|p: Value| {
            let mut bytes = vec![0; (width * height * 4) as usize];
            with(handle, |s| s.pad(&p, width as u32, height as u32, &mut bytes)).map(|()| bytes)
        });
        let answer = done.and_then(|b| if put(env, &out, &b) { Ok(Value::Null) } else { Err("the sheet does not fit".into()) });
        reply(env, answer)
    }

    fn Java_app_brushflow_engine_NativeEngine_colourAt(env, handle: jlong, x: jint, y: jint) -> jbyteArray {
        let c = with(handle, |s| Ok(s.committed())).and_then(|doc| guarded(|| Ok(doc.and_then(|d| studio::colour_at(&d, x, y)))));
        let Some(c) = c.ok().flatten() else { return std::ptr::null_mut() };
        let bytes = c.map(|v| (v.clamp(0.0, 1.0) * 255.0 + 0.5) as u8);
        env.byte_array_from_slice(&bytes).map_or(std::ptr::null_mut(), JByteArray::into_raw)
    }
}
