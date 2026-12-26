//! The PhotoCraft engine as one plain object, [`Studio`], and its Kotlin entry points ([`jni_api`]).
//!
//! Everything here takes and returns plain data (JSON text, numbers and RGBA bytes), so the same
//! object can later serve an iOS app through a different set of entry points.

mod brushes;
pub mod channels;
mod fluid;
#[cfg(not(target_arch = "wasm32"))]
mod glyphs;
mod paths;
mod reel;
mod screen;
#[cfg(not(target_arch = "wasm32"))]
mod jni_api;
mod studio;
mod tipped;
mod warps;
mod styles;

pub use studio::{Damage, Studio, render_page, render_part, render_seen, selection_page};
