//! Which signs a font can write, for the glyph panel.

use std::path::Path;

use serde_json::{Value, json};

/// The family a face belongs to and the signs it has, as `(families, distance from the plain face, signs)`.
fn read(bytes: &[u8]) -> Option<(Vec<String>, u16, Vec<char>)> {
    let face = ttf_parser::Face::parse(bytes, 0).ok()?;
    // 16 is the family across all weights, 1 the one of old programs.
    let families = [16, 1].into_iter().flat_map(|id| face.names().into_iter().filter(move |n| n.name_id == id)).filter_map(|n| n.to_string()).collect();
    let mut signs = Vec::new();
    for table in face.tables().cmap.into_iter().flat_map(|c| c.subtables).filter(|t| t.is_unicode()) {
        table.codepoints(|c| {
            if let Some(c) = char::from_u32(c).filter(|c| !c.is_control() && !c.is_whitespace())
                && face.glyph_index(c).is_some()
            {
                signs.push(c);
            }
        });
    }
    signs.sort_unstable();
    signs.dedup();
    Some((families, face.weight().to_number().abs_diff(400) + if face.is_italic() { 1000 } else { 0 }, signs))
}

/// `{path, signs}` of a family. The path is null for a font that is built in or not found.
pub fn of(family: &str, added: &[String]) -> Value {
    let files = photocraft_text::fonts::installed_font_files();
    let mut best: Option<(u16, String, Vec<char>)> = None;
    for path in added.iter().map(|p| Path::new(p).to_owned()).chain(files) {
        let Ok(bytes) = std::fs::read(&path) else { continue };
        let Some((families, off, signs)) = read(&bytes) else { continue };
        if families.iter().any(|f| f.eq_ignore_ascii_case(family)) && best.as_ref().is_none_or(|b| off < b.0) {
            best = Some((off, path.to_string_lossy().into_owned(), signs));
            if off == 0 {
                break;
            }
        }
    }
    best.map_or(json!({"path": null, "signs": ""}), |(_, path, signs)| json!({"path": path, "signs": signs.into_iter().collect::<String>()}))
}
