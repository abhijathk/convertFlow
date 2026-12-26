#[cfg(not(target_arch = "wasm32"))]
use std::path::Path;
use std::sync::Arc;

use crate::channels::{Eyes, Kept, Look, Sheer};
use crate::screen::Glass;
use crate::tipped::Tipped;
use photocraft_doc::{DocId, Document, LayerId};
use photocraft_engine::brush_cmds::{LiveStroke, LiveStrokeExt, mixer_live::LiveMixer};
use photocraft_engine::color_cmds::{ColorExt, embedded_profile};
use photocraft_engine::paint::StrokePoint;
use photocraft_engine::retouch_cmds::{LiveDab, LiveRetouch, LiveRetouchExt};
use photocraft_engine::{DocState, Session, command_specs};
#[cfg(not(target_arch = "wasm32"))]
use photocraft_format::PcraftWriter;
use photocraft_format::SaveOptions;
use photocraft_geom::Rect;
use photocraft_io::{ExportOptions, ImportOptions, XmpEmbed};
use photocraft_raster::Interrupt;
use serde_json::{Value, json};

type Res<T> = Result<T, String>;

const NOTHING_OPEN: &str = "no picture is open";

fn is_native(name: &str) -> bool {
    name.rsplit_once('.').is_some_and(|(_, e)| e.eq_ignore_ascii_case(photocraft_format::EXTENSION))
}

fn previews(doc: &Document) -> SaveOptions {
    SaveOptions {
        thumbnail: Some(photocraft_compose::thumbnail(doc, 512)),
        composite: Some(photocraft_compose::thumbnail(doc, 1024)),
        preview_icc: Some(Arc::new(photocraft_io::pcraft_full_composite_icc(doc))),
        ..Default::default()
    }
}

fn text(e: impl std::fmt::Display) -> String {
    e.to_string()
}

/// Points as the arrays every painting command reads: some of them refuse the object form.
fn point_arrays(points: &[StrokePoint]) -> Value {
    let one = |p: &StrokePoint| {
        let rotation = p.rotation_present.map_or(-1, i32::from);
        json!([p.x, p.y, p.pressure, p.tilt_x, p.tilt_y, p.rotation, p.time, p.wheel, i32::from(p.pressure_present), rotation])
    };
    Value::Array(points.iter().map(one).collect())
}

/// Layers with their groups' contents as one list, with what a layer panel shows and the engine's list leaves out.
fn flatten(layers: Value, depth: u32, doc: &Document, out: &mut Vec<Value>) {
    let Value::Array(layers) = layers else { return };
    for mut row in layers {
        let children = row.as_object_mut().and_then(|o| o.remove("children"));
        if let Some(l) = row["id"].as_u64().and_then(|id| doc.layer(LayerId(id))) {
            row["alphaLocked"] = json!(l.locks.transparency && !doc.is_background(l.id));
            row["locked"] = json!(l.locks.all);
            if let Some(m) = &l.mask {
                row["maskEnabled"] = json!(m.enabled);
                row["maskLinked"] = json!(m.linked);
            }
            if let Some(m) = &l.vector_mask {
                row["vectorMaskLinked"] = json!(m.linked);
            }
            if let photocraft_doc::LayerContent::Smart(s) = &l.content {
                row["stackMode"] = json!(s.stack_mode.map(|m| m.id()));
            }
            row["video"] = json!(l.video.is_some());
            row["altered"] = json!(l.video.as_ref().is_some_and(|v| v.show_altered));
            row["background"] = json!(doc.is_background(l.id));
            row["hasEffects"] = json!(!l.effects.items.is_empty());
        }
        row["depth"] = json!(depth);
        out.push(row);
        if let Some(children) = children {
            flatten(children, depth + 1, doc, out);
        }
    }
}

/// The part of the picture a caller has to draw again.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Damage {
    None,
    Area(Rect),
    All,
}

impl Damage {
    fn area(r: Rect) -> Self {
        if r.is_empty() { Self::None } else { Self::Area(r) }
    }
}

enum Preview {
    Stroke(Box<LiveStroke>),
    Dab(Box<LiveDab>),
    Mixer(Box<LiveMixer>),
    Retouch(Box<LiveRetouch>),
    /// The engine shows nothing until the stroke ends (a tool or layer it cannot preview).
    OnRelease,
}

struct Stroke {
    command: String,
    params: Value,
    points: Vec<StrokePoint>,
    preview: Preview,
    /// A brush of the library for a tool that has a round tip only.
    tipped: Option<Box<Tipped>>,
}

impl Stroke {
    fn doc(&self) -> Option<&Arc<Document>> {
        self.tipped.as_ref().map(|t| &t.doc).or_else(|| self.made())
    }

    /// What the tool itself shows.
    fn made(&self) -> Option<&Arc<Document>> {
        match &self.preview {
            Preview::Stroke(l) => Some(&l.doc),
            Preview::Dab(l) => Some(&l.doc),
            Preview::Mixer(l) => Some(&l.doc),
            Preview::Retouch(l) => Some(&l.doc),
            Preview::OnRelease => None,
        }
    }

    fn push(&mut self, points: &[StrokePoint]) -> Res<Damage> {
        self.points.extend_from_slice(points);
        let area = match &mut self.preview {
            Preview::Stroke(l) => l.push(points),
            Preview::Dab(l) => l.push(points),
            Preview::Mixer(l) => l.push(points),
            Preview::Retouch(l) => l.push(points),
            Preview::OnRelease => Ok(Rect::EMPTY),
        };
        let mut area = area.map_err(text)?;
        if let Some(mut t) = self.tipped.take() {
            area = area.union(&t.push(points)?);
            if let Some(made) = self.made() {
                t.show(made, area)?;
            }
            self.tipped = Some(t);
        }
        Ok(Damage::area(area))
    }
}

const NO_FLUID: &str = "no Fluid Warp is open";

/// An editing session with at most one stroke being drawn.
pub struct Studio {
    session: Session,
    stroke: Option<Stroke>,
    #[cfg(not(target_arch = "wasm32"))]
    writer: PcraftWriter,
    /// The document and revision the caller last drew.
    drawn: Option<(u64, u64)>,
    eyes: Option<Eyes>,
    glass: Option<Arc<Glass>>,
    pad: crate::brushes::Pad,
    puppet: Option<crate::warps::Puppet>,
    sheer: Option<Sheer>,
    fluid: Option<crate::fluid::Fluid>,
    /// The selection before it was refined.
    kept: Option<Kept>,
    /// The name the user gave a picture that is open.
    name: Option<(DocId, String)>,
    #[cfg(not(target_arch = "wasm32"))]
    library: Option<crate::brushes::Library>,
}

impl Default for Studio {
    fn default() -> Self {
        Self::new()
    }
}

impl Studio {
    pub fn new() -> Self {
        Self {
            session: Session::new(),
            stroke: None,
            #[cfg(not(target_arch = "wasm32"))]
            writer: PcraftWriter::new(),
            drawn: None,
            eyes: None,
            glass: None,
            pad: crate::brushes::Pad::default(),
            puppet: None,
            sheer: None,
            fluid: None,
            kept: None,
            name: None,
            #[cfg(not(target_arch = "wasm32"))]
            library: None,
        }
    }

    /// Run one engine command. A stroke that is being drawn goes on when the command only asked something. After one that
    /// changed the picture or what is in hand it is dropped: a command never lands in the middle of a stroke.
    pub fn command(&mut self, id: &str, params: Value) -> Res<Value> {
        let before = self.stroke.is_some().then(|| self.ground());
        let done = self.run(id, params);
        if before.is_some_and(|b| b != self.ground()) {
            self.stroke_cancel();
        }
        done
    }

    /// What a stroke stands on: the picture as it is, its layer and its channel.
    fn ground(&self) -> impl PartialEq + use<> {
        self.session.active().map(|s| (self.session.active_index(), s.revision, s.active_layer, s.channel_view.target))
    }

    fn run(&mut self, id: &str, params: Value) -> Res<Value> {
        match id {
            "brushflow.addGuides" => self.add_guides(&params),
            "brushflow.brush" => crate::brushes::settings(&self.session, &params),
            #[cfg(not(target_arch = "wasm32"))]
            "brushflow.library" => {
                let brush = (*self.session.tools.brush).clone();
                let (library, warnings) = crate::brushes::Library::open(&mut self.session, params["dir"].as_str().ok_or("need `dir`")?)?;
                *self.session.tools.brush = brush;
                self.library = Some(library);
                Ok(json!({"warnings": warnings}))
            }
            #[cfg(not(target_arch = "wasm32"))]
            "brushflow.keepLibrary" => match &mut self.library {
                Some(l) => l.keep(&mut self.session).map(|()| Value::Null),
                None => Ok(Value::Null),
            },
            "brushflow.style" => Ok(crate::styles::read(&self.session).unwrap_or_default()),
            "brushflow.setStyle" => {
                let mut params = params;
                let scale = params.as_object_mut().and_then(|o| o.remove("scale")).and_then(|s| s.as_f64()).unwrap_or(100.0);
                crate::styles::prepared(&mut params["effects"], scale)?;
                self.session.execute("layer.layerStyle.replace", params).map_err(text)
            }
            "brushflow.move" => self.move_layers(params),
            "brushflow.symmetryLine" => self.symmetry_line(&params),
            "brushflow.guideLayout" => {
                let l = photocraft_engine::guide_layout::calculate(&self.session, &params).map_err(text)?;
                Ok(json!({"vertical": l.added.vertical, "horizontal": l.added.horizontal}))
            }
            "brushflow.rename" => {
                let doc = &self.session.active().ok_or(NOTHING_OPEN)?.doc;
                self.name = Some((doc.id, params["name"].as_str().ok_or("need `name`")?.to_owned()));
                Ok(Value::Null)
            }
            "brushflow.strangeProfile" => Ok(self.strange_profile().unwrap_or_default()),
            "brushflow.forgetDetails" => self
                .session
                .edit("Remove Details", |doc, _| {
                    doc.metadata.xmp = None;
                    doc.metadata.exif = None;
                    doc.metadata.text.clear();
                    Ok(())
                })
                .map(|()| Value::Null)
                .map_err(text),
            "brushflow.historyBytes" => {
                let state = self.session.active().ok_or(NOTHING_OPEN)?;
                let alone = DocState::new(Document::clone(&state.doc), None).memory_bytes();
                Ok(json!(state.memory_bytes().saturating_sub(alone)))
            }
            // What the picture and its undo steps take, in bytes.
            "brushflow.memory" => {
                let state = self.session.active().ok_or(NOTHING_OPEN)?;
                Ok(json!(state.memory_bytes()))
            }
            #[cfg(not(target_arch = "wasm32"))]
            "brushflow.glyphs" => {
                let added: Vec<String> = serde_json::from_value(params["added"].clone()).unwrap_or_default();
                Ok(crate::glyphs::of(params["family"].as_str().ok_or("need `family`")?, &added))
            }
            #[cfg(not(target_arch = "wasm32"))]
            "brushflow.addFont" => {
                let bytes = std::fs::read(params["path"].as_str().ok_or("need `path`")?).map_err(text)?;
                let mut text = photocraft_text::shared().lock().map_err(|_| "the fonts are not available")?;
                let names = text.register_font_data(bytes);
                if names.is_empty() { Err("this file holds no font".into()) } else { Ok(json!(names)) }
            }
            "brushflow.pour" => self.pour(&params),
            "brushflow.turn" => crate::reel::turn(&mut self.session, &params),
            "brushflow.fitPath" => crate::paths::fitted(&params),
            "brushflow.shapes" => Ok(crate::paths::shapes(&self.session)),
            "brushflow.curvature" => crate::paths::curved(&params),
            "brushflow.warp" => crate::warps::warp(&params),
            "brushflow.planes" => crate::warps::planes(&params),
            "brushflow.scene" => {
                let doc = &self.session.active().ok_or("no document")?.doc;
                crate::warps::scene(&params, doc.size.width, doc.size.height)
            }
            "brushflow.sheer.begin" => {
                let state = self.session.active().ok_or("no document")?;
                let mask = || state.active_layer.and_then(|id| state.doc.layer(id)).and_then(|l| l.mask.as_ref()).map(|m| m.surface.clone());
                self.kept = state.doc.selection.clone().or_else(mask).map(|s| Kept(Arc::new(s)));
                Ok(json!({"any": self.kept.is_some()}))
            }
            "brushflow.sheer" => {
                self.sheer = params["how"].as_str().and_then(Look::named).map(|how| Sheer {
                    how,
                    strength: params["strength"].as_f64().unwrap_or(0.5) as f32,
                    instead: if params["original"] == true || params["edge"].is_number() { self.kept.clone() } else { None },
                    edge: params["edge"].as_f64(),
                });
                Ok(Value::Null)
            }
            "brushflow.sheer.end" => {
                self.sheer = None;
                self.kept = None;
                Ok(Value::Null)
            }
            #[cfg(not(target_arch = "wasm32"))]
            "brushflow.writeText" => {
                let path = params["path"].as_str().ok_or("need `path`")?;
                std::fs::write(path, params["text"].as_str().unwrap_or_default()).map_err(text)?;
                Ok(Value::Null)
            }
            #[cfg(not(target_arch = "wasm32"))]
            "brushflow.copyFile" => {
                let place = |key: &str| params[key].as_str().ok_or_else(|| format!("need `{key}`"));
                std::fs::copy(place("from")?, place("to")?).map_err(text)?;
                Ok(Value::Null)
            }
            #[cfg(not(target_arch = "wasm32"))]
            "brushflow.readText" => std::fs::read_to_string(params["path"].as_str().ok_or("need `path`")?).map(Value::String).map_err(text),
            "brushflow.fluid.begin" => {
                let state = self.session.active().ok_or(NOTHING_OPEN)?;
                self.fluid = Some(crate::fluid::Fluid::begin(&state.doc, state.active_layer)?);
                Ok(Value::Null)
            }
            "brushflow.fluid" => self.fluid.as_mut().ok_or(NO_FLUID)?.command(&params),
            "brushflow.fluid.grid" => Ok(self.fluid.as_ref().ok_or(NO_FLUID)?.grid(&params)),
            "brushflow.fluid.strokes" => Ok(self.fluid.as_ref().ok_or(NO_FLUID)?.params()),
            "brushflow.fluid.end" => {
                self.drawn = None;
                let done = self.fluid.take();
                match done {
                    Some(f) if params["keep"] == true => self.session.execute("filter.liquify", f.params()).map_err(text),
                    _ => Ok(Value::Null),
                }
            }
            "brushflow.puppet.begin" => {
                self.puppet = Some(crate::warps::Puppet::begin(&self.session)?);
                Ok(Value::Null)
            }
            "brushflow.puppet.solve" => self.puppet.as_mut().ok_or("no puppet warp is open")?.solve(&params),
            "brushflow.puppet.rest" => self.puppet.as_ref().ok_or("no puppet warp is open")?.rest(&params),
            "brushflow.puppet.end" => {
                self.puppet = None;
                Ok(Value::Null)
            }
            "brushflow.strokePath" => {
                // The engine strokes a path with the brush in its hand.
                let brush = photocraft_engine::brush_cmds::resolve_brush(&self.session, &params["with"], id).map_err(text)?;
                self.with_brush_kept(|s| {
                    *s.tools.brush = brush;
                    s.execute("path.stroke", params["path"].clone())
                })
            }
            "brushflow.saveBrush" => {
                let brush = crate::brushes::whole(&self.session, &params)?;
                self.with_brush_kept(|s| s.execute("brush.presets.save", json!({"name": params["name"], "brush": brush})))
            }
            _ if id.starts_with("brush.presets.") || id == "edit.defineBrushPreset" => self.with_brush_kept(|s| s.execute(id, params)),
            _ => self.session.execute(id, params).map_err(text),
        }
    }

    /// The engine takes a brush in hand when it saves one. Here every tool names its own brush for each stroke, and the
    /// one in the engine's hand stays the plain one those settings start from.
    fn with_brush_kept(&mut self, work: impl FnOnce(&mut Session) -> photocraft_engine::Result<Value>) -> Res<Value> {
        let brush = (*self.session.tools.brush).clone();
        let done = work(&mut self.session).map_err(text);
        *self.session.tools.brush = brush;
        done
    }

    /// Trial strokes with a brush on a sheet of their own. See [`crate::brushes::Pad::draw`].
    ///
    /// With `photo` on, what the commands make of the picture itself, in small.
    pub fn pad(&mut self, params: &Value, width: u32, height: u32, out: &mut [u8]) -> Res<()> {
        self.pad.draw(&self.session, params, width, height, out)
    }

    /// Repeats strokes on the other side of the line through `points`. A tool setting: no step and no path in the picture.
    fn symmetry_line(&mut self, params: &Value) -> Res<Value> {
        use photocraft_engine::symmetry_cmds::{PaintingSymmetry, SymmetryAxis};
        let points: Vec<[f64; 2]> = serde_json::from_value(params["points"].clone()).map_err(text)?;
        let segments: Vec<_> = points.windows(2).map(|w| [w[0], w[1]]).filter(|[a, b]| a != b && [a, b].iter().all(|p| p.iter().all(|v| v.is_finite()))).collect();
        if segments.is_empty() {
            return Err("a mirror line needs two points".into());
        }
        let open = self.session.active_mut().ok_or(NOTHING_OPEN)?;
        open.symmetry = Some(PaintingSymmetry::Path(SymmetryAxis { source: "Wave".into(), layer: None, segments }));
        Ok(Value::Null)
    }

    /// A drag with the Move tool by `dx`, `dy`, with the settings PhotoCraft's own Move tool gives the command: the
    /// selection goes along when whole layers move, and a layer dropped on another artboard joins it.
    fn move_layers(&mut self, mut params: Value) -> Res<Value> {
        let whole = self.session.active().is_some_and(|open| {
            let selected = open.selected_layers();
            open.doc.selection.is_some()
                && (selected.len() > 1 || selected.iter().filter_map(|id| open.doc.layer(*id)).any(photocraft_engine::transform_cmds::moves_whole))
        });
        params["selection"] = json!(whole);
        params["nest"] = json!(true);
        self.session.execute("layer.translate", params).map_err(text)
    }

    /// The names of the picture's profile and of the working space when they show colours differently and the user wants
    /// to be asked about it.
    fn strange_profile(&self) -> Option<Value> {
        let color = self.session.color();
        let doc = &self.session.active()?.doc;
        doc.icc_profile.as_ref().filter(|p| color.settings.ask_on_mismatch && color.differs_from_working(doc.mode, p))?;
        Some(json!({"profile": embedded_profile(doc)?.description, "working": color.working(doc.mode).description}))
    }

    /// Several guides in one history step called `label`: `vertical` and `horizontal` positions in pixels and a `color`
    /// for all of them. Those that are there already stay as they are.
    fn add_guides(&mut self, params: &Value) -> Res<Value> {
        let list = |key: &str| -> Vec<f64> { params[key].as_array().into_iter().flatten().filter_map(Value::as_f64).filter(|v| v.is_finite()).collect() };
        let label = params["label"].as_str().unwrap_or("New Guides");
        let hex = params["color"].as_str().and_then(|c| u32::from_str_radix(c.trim_start_matches('#'), 16).ok());
        let rgb = hex.map(|v| [(v >> 16) as u8, (v >> 8) as u8, v as u8]);
        let mut added = 0;
        self.session
            .edit(label, |doc, _| {
                for (vertical, positions) in [(true, list("vertical")), (false, list("horizontal"))] {
                    for at in positions {
                        let all = if vertical { &mut doc.guides.vertical } else { &mut doc.guides.horizontal };
                        if all.iter().any(|g| (g - at).abs() < 0.01) {
                            continue;
                        }
                        all.push(at);
                        doc.guides.set_color(vertical, at, rgb);
                        added += 1;
                    }
                }
                Ok(())
            })
            .map_err(text)?;
        Ok(json!({"added": added}))
    }

    /// The state of the open picture, or null. Layers are a flat list, top first, each with its `depth` in groups.
    /// The open picture under the name the user gave it. Undo takes no part in names, though the history holds some.
    fn named(&self) -> Option<Arc<Document>> {
        let mut doc = self.committed()?;
        if let Some((_, name)) = self.name.as_ref().filter(|(id, name)| *id == doc.id && *name != doc.name) {
            Arc::make_mut(&mut doc).name = name.clone();
        }
        Some(doc)
    }

    pub fn inspect(&self) -> Value {
        let (Some(open), Some(doc)) = (self.session.active(), self.committed()) else { return Value::Null };
        let mut v = photocraft_engine::inspect::document(open);
        let mut rows = Vec::new();
        flatten(v["layers"].take(), 0, &doc, &mut rows);
        v["layers"] = Value::Array(rows);
        v["name"] = json!(self.named().map(|d| d.name.clone()));
        let guides = |vertical: bool, at: &[f64]| -> Vec<Value> {
            at.iter().map(|p| json!({"at": p, "colour": doc.guides.color(vertical, *p).map(|[r, g, b]| format!("#{r:02x}{g:02x}{b:02x}"))})).collect()
        };
        v["guides"] = json!({"vertical": guides(true, &doc.guides.vertical), "horizontal": guides(false, &doc.guides.horizontal)});
        v["zero"] = json!(doc.ruler_origin);
        v["profile"] = json!(embedded_profile(&doc).map(|p| p.description.clone()));
        let proof = self.session.color().proof(doc.id);
        v["proofColors"] = json!(proof.enabled);
        v["gamutWarning"] = json!(proof.gamut_warning);
        v
    }

    pub fn commands(&self) -> Value {
        let list = command_specs().iter().map(|c| json!({"id": c.id, "label": c.label, "menu": c.menu, "params": c.params, "enabled": self.session.is_enabled(c.id)}));
        Value::Array(list.collect())
    }

    /// Open a file's bytes and close whatever was open, so one picture is in memory at a time.
    pub fn open_bytes(&mut self, name: &str, bytes: &[u8]) -> Res<Value> {
        if is_native(name) {
            self.show(name, photocraft_format::load_from_bytes(bytes).map_err(text)?, Vec::new(), None)
        } else {
            let r = photocraft_io::import_with_options(name, bytes, &ImportOptions::default()).map_err(text)?;
            self.show(name, r.document, r.warnings, None)
        }
    }

    /// [`Self::open_bytes`] straight from a file, which a large PSD does not have to fit in memory for.
    #[cfg(not(target_arch = "wasm32"))]
    pub fn open(&mut self, path: &str, name: &str) -> Res<Value> {
        let file = Path::new(path);
        if is_native(name) {
            self.show(name, photocraft_format::load_path(file).map_err(text)?, Vec::new(), Some(path.to_owned()))
        } else {
            let r = photocraft_io::import_file(name, file, &ImportOptions::default(), &Interrupt::NONE).map_err(text)?;
            self.show(name, r.document, r.warnings, None)
        }
    }

    fn show(&mut self, name: &str, mut doc: Document, mut warnings: Vec<String>, path: Option<String>) -> Res<Value> {
        if is_native(name) {
            warnings = photocraft_io::open_warnings(&doc);
        }
        doc.name = name.rsplit_once('.').map_or(name, |(stem, _)| stem).to_owned();
        self.close_all();
        self.session.add_document(doc, path);
        Ok(json!({"warnings": warnings}))
    }

    pub fn close_all(&mut self) {
        self.stroke = None;
        self.drawn = None;
        #[cfg(not(target_arch = "wasm32"))]
        {
            self.writer = PcraftWriter::new();
        }
        while !self.session.documents().is_empty() {
            self.session.close(0);
        }
    }

    /// Save the layered picture in the engine's own format. Writes only what changed since the last save.
    #[cfg(not(target_arch = "wasm32"))]
    pub fn save(&mut self, path: &str) -> Res<Value> {
        let doc = self.named().ok_or(NOTHING_OPEN)?;
        self.writer.save_path(&doc, Path::new(path), &previews(&doc)).map_err(text)?;
        self.session.saved_to(path.to_owned());
        // The session names a document after its file. Here the file's name is the app's own business.
        if let Some(open) = self.session.active_mut() {
            std::sync::Arc::make_mut(open.doc_mut()).name = doc.name.clone();
        }
        Ok(json!({}))
    }

    /// The layered picture in the engine's own format, for a caller that stores it.
    pub fn save_bytes(&self) -> Res<Vec<u8>> {
        let doc = self.named().ok_or(NOTHING_OPEN)?;
        photocraft_format::save_to_bytes(&doc, &previews(&doc)).map_err(text)
    }

    /// A copy in `format` (an extension, such as `png` or `psd`) and what that format could not keep. `how` may hold
    /// `quality` 1..100, `width` and `height` with `resample`, `transparency`, `srgb`, `profile` (keep it in the file),
    /// `contact` (only the copyright and contact details of the metadata) and `small` (PNG with at most 256 colours).
    pub fn export_bytes(&self, format: &str, how: &Value) -> Res<(Vec<u8>, Vec<String>)> {
        let open = &self.session.active().ok_or(NOTHING_OPEN)?.doc;
        let on = |key: &str, start: bool| how[key].as_bool().unwrap_or(start);
        let flat = !matches!(format, "psd" | "psb" | "pcraft");
        let mut steps: Vec<(&str, Value)> = Vec::new();
        if let (Some(w), Some(h)) = (how["width"].as_u64(), how["height"].as_u64())
            && (w, h) != (u64::from(open.size.width), u64::from(open.size.height))
        {
            steps.push(("image.imageSize", json!({"width": w, "height": h, "resample": how["resample"].as_str().unwrap_or("automatic")})));
        }
        if !on("transparency", true) && flat || !on("layers", true) && !flat {
            steps.push(("layer.flattenImage", json!({})));
        }
        if on("srgb", false) {
            steps.push(("edit.convertToProfile", json!({"profile": "srgb", "flatten": flat})));
        }
        if on("small", false) && format == "png" {
            steps.push(("image.mode.indexedColor", json!({})));
        }
        if !on("profile", true) {
            steps.push(("edit.assignProfile", json!({"profile": "none"})));
        }
        let mut changed = None;
        if !steps.is_empty() {
            let mut copy = Session::new();
            copy.add_document(Document::clone(open), None);
            for (id, params) in steps {
                copy.execute(id, params).map_err(text)?;
            }
            changed = copy.active().map(|d| d.doc.clone());
        }
        let mut options = ExportOptions::default();
        if let Some(q) = how["quality"].as_u64() {
            let q = q.clamp(1, 100) as u8;
            options.encode.jpeg_quality = q;
            options.encode.webp_lossless = q == 100;
            options.encode.webp_quality = q;
        }
        if on("contact", false) {
            options.xmp = XmpEmbed::Contact;
            options.strip_exif = true;
        }
        let out = photocraft_io::export(changed.as_ref().unwrap_or(open), format, &options).map_err(text)?;
        Ok((out.bytes, out.warnings))
    }

    /// [`Self::export_bytes`] into a file. The open picture is not renamed.
    #[cfg(not(target_arch = "wasm32"))]
    pub fn export(&self, path: &str, format: &str, how: &Value) -> Res<Value> {
        let (bytes, warnings) = self.export_bytes(format, how)?;
        photocraft_format::atomic_write(Path::new(path), &bytes).map_err(text)?;
        Ok(json!({"warnings": warnings, "bytes": bytes.len()}))
    }

    /// The paint bucket on the active layer, with `reference` saying where the colour stops. One step.
    fn pour(&mut self, params: &Value) -> Res<Value> {
        let state = self.session.active().ok_or("no document")?;
        let layer = state.active_layer.ok_or("no layer is picked")?;
        let (selection, before) = (state.doc.selection.clone(), state.revision);
        let mode = if selection.is_some() { "intersect" } else { "replace" };
        let step = format!("pour {before}");
        let steps = [
            ("layer.select", json!({"layer": params["reference"]})),
            ("select.magicWand", json!({"x": params["x"], "y": params["y"], "tolerance": params["tolerance"], "mode": mode, "coalesce": step})),
            ("layer.select", json!({"layer": layer.0})),
            ("edit.fill", json!({"color": params["color"], "opacity": params["opacity"], "coalesce": step})),
        ];
        let done = steps.into_iter().try_for_each(|(id, p)| self.session.execute(id, p).map(|_| ()).map_err(text));
        if done.is_err() {
            if self.session.active().is_some_and(|s| s.revision != before) {
                self.session.step_back();
            }
            self.session.execute("layer.select", json!({"layer": layer.0})).map_err(text)?;
            return done.map(|()| Value::Null);
        }
        let state = self.session.active_mut().ok_or("no document")?;
        Arc::make_mut(state.doc_mut()).selection = selection;
        state.revision += 1;
        state.record_unknown_damage();
        Ok(Value::Null)
    }

    /// Start drawing with `command` (`paint.stroke`, `paint.smudge`, …). `params` has no points: they come here and
    /// through [`Self::stroke_push`].
    pub fn stroke_begin(&mut self, command: &str, mut params: Value, points: Vec<StrokePoint>) -> Res<Damage> {
        self.stroke_cancel();
        crate::brushes::with_tips(&self.session, &mut params)?;
        let library = params.as_object_mut().and_then(|o| o.remove("library"));
        if let (Some(l), Some(size)) = (&library, params["size"].as_f64()) {
            params["size"] = json!(size * crate::tipped::reach(&self.session, l)?);
            params["hardness"] = json!(if command == "paint.backgroundEraser" { 1 } else { 100 });
        }
        let mut start = params.clone();
        start["points"] = point_arrays(&points);
        let mut tipped = library.map(|l| Tipped::begin(&self.session, &l, &start["points"])).transpose()?.map(Box::new);
        let (preview, damage) = match command {
            "paint.stroke" | "paint.pencil" => match LiveStroke::begin_with(&self.session, command, &start) {
                Ok(l) => {
                    let damage = Damage::area(l.initial_damage().union(&l.bounds()));
                    (Preview::Stroke(Box::new(l)), damage)
                }
                Err(e) => return Err(text(e)),
            },
            "paint.mixerBrush" => {
                let l = LiveMixer::begin(&self.session, &start).map_err(text)?;
                let damage = Damage::area(l.bounds());
                (Preview::Mixer(Box::new(l)), damage)
            }
            "paint.cloneStamp" | "paint.historyBrush" | "paint.healingBrush" => {
                let l = LiveRetouch::begin(&self.session, command, &start).map_err(text)?;
                let damage = Damage::area(l.bounds());
                (Preview::Retouch(Box::new(l)), damage)
            }
            _ => match LiveDab::begin(&self.session, command, &start) {
                Ok(l) => {
                    let damage = Damage::area(l.bounds());
                    (Preview::Dab(Box::new(l)), damage)
                }
                Err(_) => (Preview::OnRelease, Damage::None),
            },
        };
        let mut damage = damage;
        let made = Stroke { command: command.to_owned(), params, points, preview, tipped: None };
        if let Some(t) = &mut tipped {
            let mut area = t.first();
            if let Damage::Area(r) = damage {
                area = area.union(&r);
            }
            if let Some(made) = made.made() {
                damage = Damage::area(t.show(made, area)?);
            }
        }
        self.stroke = Some(Stroke { tipped, ..made });
        Ok(damage)
    }

    pub fn stroke_push(&mut self, points: &[StrokePoint]) -> Res<Damage> {
        match &mut self.stroke {
            Some(s) => s.push(points),
            None => Ok(Damage::None),
        }
    }

    /// Put the stroke into the picture as one history step.
    pub fn stroke_end(&mut self) -> Res<Value> {
        let Some(Stroke { command, mut params, points, preview, tipped }) = self.stroke.take() else { return Ok(Value::Null) };
        params["points"] = point_arrays(&points);
        match preview {
            Preview::Stroke(l) => {
                params["seed"] = json!(l.seed);
                self.session.offer_live_stroke(*l).map_err(text)?;
            }
            Preview::Dab(l) => self.session.offer_live_dab(*l).map_err(text)?,
            Preview::Mixer(l) => params = l.prepare_commit(&mut self.session).map_err(text)?,
            // Healing blends when the stroke ends, so its preview is not what the picture keeps.
            Preview::Retouch(l) if command != "paint.healingBrush" => self.session.offer_live_retouch(*l).map_err(text)?,
            Preview::Retouch(_) | Preview::OnRelease => {}
        }
        // The caller drew the preview, whose pixels the commit keeps; it still redraws the stroke's area once.
        let done = self.session.execute(&command, params).map_err(text)?;
        if let Some(t) = tipped {
            t.finish(&mut self.session)?;
        }
        Ok(done)
    }

    /// Forget the stroke being drawn. Nothing reaches the picture or its history.
    pub fn stroke_cancel(&mut self) {
        if self.stroke.take().is_some() {
            self.drawn = None;
        }
    }

    /// What changed in the committed picture since the last call.
    pub fn take_damage(&mut self) -> Damage {
        let eyes = self.eyes();
        if eyes != self.eyes && self.session.active().is_some() {
            self.eyes = eyes;
            self.drawn = None;
        }
        let glass = self.look_through();
        if glass != self.glass {
            self.glass = glass;
            self.drawn = None;
        }
        let Some(d) = self.session.active() else {
            return if self.drawn.take().is_some() { Damage::All } else { Damage::None };
        };
        let now = (d.doc.id.0, d.revision);
        let damage = match self.drawn {
            // A selection changes how the whole picture looks while it is being refined.
            Some((_, revision)) if self.sheer.is_some() && revision != now.1 => Damage::All,
            Some((id, revision)) if id == now.0 => d.damage_since(revision).map_or(Damage::All, Damage::area),
            _ => Damage::All,
        };
        self.drawn = Some(now);
        damage
    }

    /// The picture to draw: with the stroke so far while one is being drawn. Cheap; rendering it needs no lock on `self`.
    pub fn shown(&self) -> Option<Arc<Document>> {
        let doc = self.drawn_on()?;
        // A duotone shows its inks.
        Some(photocraft_engine::mode_cmds::display_document(&doc).map_or(doc, Arc::new))
    }

    /// What the screen makes of the colours of [`Self::shown`], or `None` when they go to it unchanged.
    pub fn glass(&self) -> Option<Arc<Glass>> {
        self.look_through()
    }

    fn look_through(&self) -> Option<Arc<Glass>> {
        Glass::of(&self.session, &self.session.active()?.doc, self.glass.clone())
    }

    fn drawn_on(&self) -> Option<Arc<Document>> {
        if let Some(doc) = self.stroke.as_ref().and_then(Stroke::doc) {
            return Some(doc.clone());
        }
        if let Some(f) = &self.fluid {
            return Some(f.doc().clone());
        }
        self.session.active().map(|d| d.doc.clone())
    }

    /// What the eyes of the Channels panel show, or `None` when that is just the picture.
    pub fn eyes(&self) -> Option<Eyes> {
        let open = self.session.active()?;
        let doc = self.shown()?;
        let o = open.mask_overlay;
        (self.sheer.is_some() || !open.channel_view.is_plain(&doc)).then(|| Eyes {
            sheer: self.sheer.clone(),
            view: open.channel_view.clone(),
            mask: o.color.to_rgb(),
            mask_opacity: o.opacity.clamp(0.0, 1.0),
            in_color: self.session.prefs().interface.show_channels_in_color,
        })
    }

    /// The committed picture's selection, whatever is being drawn.
    pub fn committed(&self) -> Option<Arc<Document>> {
        self.session.active().map(|d| d.doc.clone())
    }
}

/// [`render_part`] as `eyes` show it.
pub fn render_seen(doc: &Document, glass: Option<&Glass>, eyes: Option<&Eyes>, factor: u32, px: i32, py: i32, side: u32, part: Rect, out: &mut [u8]) -> Res<()> {
    render_through(doc, glass, factor, px, py, side, part, out)?;
    let Some(eyes) = eyes else { return Ok(()) };
    let (k, n) = (factor as i32, side as i32);
    let part = part.intersect(&Rect::new(0, 0, n, n));
    let corner = (px * n * k, py * n * k);
    let source = Rect::new(corner.0 + part.x0 * k, corner.1 + part.y0 * k, corner.0 + part.x1 * k, corner.1 + part.y1 * k);
    let source = source.intersect(&doc.bounds());
    if source.is_empty() {
        return Ok(());
    }
    let (w, h) = (source.width().div_ceil(factor) as usize, source.height().div_ceil(factor) as usize);
    let at = |y: usize| ((part.y0 as usize + y) * side as usize + part.x0 as usize) * 4;
    let mut cells: Vec<[f32; 4]> = (0..h).flat_map(|y| out[at(y)..at(y) + w * 4].as_chunks::<4>().0.iter().map(|c| c.map(|v| f32::from(v) / 255.0)).collect::<Vec<_>>()).collect();
    crate::channels::look(doc, eyes, source, factor, &mut cells);
    for (y, row) in cells.chunks_exact(w).enumerate() {
        for (o, c) in out[at(y)..at(y) + w * 4].as_chunks_mut::<4>().0.iter_mut().zip(row) {
            *o = c.map(|v| (v.clamp(0.0, 1.0) * 255.0 + 0.5) as u8);
        }
    }
    Ok(())
}

/// A page of the picture, `side` × `side` cells of `factor` × `factor` pixels, as premultiplied RGBA for the screen.
/// Outside the picture it is clear.
pub fn render_page(doc: &Document, factor: u32, px: i32, py: i32, side: u32, out: &mut [u8]) -> Res<()> {
    out.fill(0);
    render_part(doc, factor, px, py, side, Rect::new(0, 0, side as i32, side as i32), out)
}

/// The cells `part` of a page again, counted from its corner. The rest of `out` stays as it is.
pub fn render_part(doc: &Document, factor: u32, px: i32, py: i32, side: u32, part: Rect, out: &mut [u8]) -> Res<()> {
    render_through(doc, None, factor, px, py, side, part, out)
}

/// [`render_part`] with the colours the screen needs.
#[allow(clippy::too_many_arguments)]
pub fn render_through(doc: &Document, glass: Option<&Glass>, factor: u32, px: i32, py: i32, side: u32, part: Rect, out: &mut [u8]) -> Res<()> {
    let (k, n) = (factor as i32, side as i32);
    let part = part.intersect(&Rect::new(0, 0, n, n));
    if out.len() < (side * side * 4) as usize {
        return Err("the page does not fit".into());
    }
    let corner = (px * n * k, py * n * k);
    let source = Rect::new(corner.0 + part.x0 * k, corner.1 + part.y0 * k, corner.0 + part.x1 * k, corner.1 + part.y1 * k);
    let source = source.intersect(&doc.bounds());
    if source.is_empty() {
        return Ok(());
    }
    // The engine draws whole pixels far faster than small views. Up to a quarter it is quicker to take the mean of those.
    if k > 4 {
        let page = photocraft_compose::viewport::render_page(doc, source, factor, Interrupt::NONE)?;
        for (y, line) in page.px.chunks_exact((page.rect.width() as usize).max(1)).enumerate() {
            put(line.iter().copied(), part.x0 as usize, part.y0 as usize + y, side as usize, glass, out);
        }
        return Ok(());
    }
    let mut top = source.y0;
    while top < source.y1 {
        let strip = Rect::new(source.x0, top, source.x1, (top + 32 * k).min(source.y1));
        let drawn = photocraft_compose::viewport::render_page(doc, strip, 1, Interrupt::NONE)?;
        let width = strip.width() as usize;
        for (i, rows) in drawn.px.chunks(width * k as usize).enumerate() {
            let y = ((top - corner.1) / k) as usize + i;
            if k == 1 {
                put(rows.iter().copied(), part.x0 as usize, y, side as usize, glass, out);
                continue;
            }
            let mut sums = vec![[0f32; 4]; width.div_ceil(k as usize)];
            for row in rows.chunks_exact(width) {
                for (sum, cell) in sums.iter_mut().zip(row.chunks(k as usize)) {
                    for [r, g, b, a] in cell {
                        *sum = [sum[0] + r * a, sum[1] + g * a, sum[2] + b * a, sum[3] + a];
                    }
                }
            }
            let height = rows.len() / width;
            let mean = sums.iter().enumerate().map(|(x, s)| {
                let area = ((width - x * k as usize).min(k as usize) * height) as f32;
                let a = if s[3] > 0.0 { s[3] } else { 1.0 };
                [s[0] / a, s[1] / a, s[2] / a, s[3] / area]
            });
            put(mean, part.x0 as usize, y, side as usize, glass, out);
        }
        top = strip.y1;
    }
    Ok(())
}

/// The colours of `part` into a picture of this width, premultiplied.
pub(crate) fn put_part(px: &[[f32; 4]], part: Rect, width: usize, out: &mut [u8]) {
    for (y, line) in px.chunks_exact(part.width() as usize).enumerate() {
        put(line.iter().copied(), part.x0 as usize, part.y0 as usize + y, width, None, out);
    }
}

/// One row of colours into a page, premultiplied.
fn put(line: impl Iterator<Item = [f32; 4]>, x: usize, y: usize, side: usize, glass: Option<&Glass>, out: &mut [u8]) {
    let row = &mut out[(y * side + x) * 4..(y + 1) * side * 4];
    if let Some(glass) = glass {
        return glass.row(line, row.as_chunks_mut::<4>().0);
    }
    for ([r, g, b, a], o) in line.zip(row.as_chunks_mut::<4>().0) {
        let a = a.clamp(0.0, 1.0);
        let q = |v: f32| (v.clamp(0.0, 1.0) * a * 255.0 + 0.5) as u8;
        *o = [q(r), q(g), q(b), (a * 255.0 + 0.5) as u8];
    }
}

/// The selection on a page: 255 in each cell that is at least half selected, else 0. False when nothing is selected.
pub fn selection_page(doc: &Document, factor: u32, px: i32, py: i32, side: u32, out: &mut [u8]) -> bool {
    out.fill(0);
    let Some(selection) = &doc.selection else { return false };
    let source = page_source(doc, factor, px, py, side);
    let mut row = Vec::new();
    for (y, line) in (source.y0..source.y1).step_by(factor as usize).zip(out.chunks_exact_mut(side as usize)) {
        selection.read_region_into(Rect::new(source.x0, y, source.x1, y + 1), &mut row);
        for (o, v) in line.iter_mut().zip(row.iter().step_by(factor as usize)) {
            *o = if *v >= 0.5 { 255 } else { 0 };
        }
    }
    true
}

fn page_source(doc: &Document, factor: u32, px: i32, py: i32, side: u32) -> Rect {
    let span = side as i32 * factor as i32;
    Rect::new(px * span, py * span, (px + 1) * span, (py + 1) * span).intersect(&doc.bounds())
}

/// A picture of one layer alone, fitted into `side` × `side`, as premultiplied RGBA. Returns its width and height.
pub fn layer_thumbnail(doc: &Document, layer: u64, side: u32, out: &mut [u8]) -> Res<(u32, u32)> {
    let mut alone = doc.clone();
    alone.selection = None;
    let mut kept = doc.layer(LayerId(layer)).ok_or("no such layer")?.clone();
    kept.visible = true;
    kept.clipped = false;
    kept.opacity = 1.0;
    kept.blend = photocraft_doc::BlendMode::Normal;
    alone.layers = vec![kept].into();
    let image = photocraft_compose::thumbnail(&alone, side);
    premultiply(&image.pixels, out);
    Ok((image.width, image.height))
}

/// The mask of a layer fitted into `side` × `side`, as grey RGBA. Returns its width and height.
pub fn mask_thumbnail(doc: &Document, layer: u64, side: u32, out: &mut [u8]) -> Res<(u32, u32)> {
    let mask = doc.layer(LayerId(layer)).and_then(|l| l.mask.as_ref()).ok_or("this layer has no mask")?;
    let (w, h) = (doc.size.width, doc.size.height);
    let k = f64::from(side) / f64::from(w.max(h)).max(1.0);
    let (tw, th) = (((f64::from(w) * k) as u32).clamp(1, side), ((f64::from(h) * k) as u32).clamp(1, side));
    for y in 0..th {
        for x in 0..tw {
            let at = |v: u32, k: f64| ((f64::from(v) + 0.5) / k) as i32;
            let g = (mask.surface.sample_channel(at(x, k), at(y, k), 0).clamp(0.0, 1.0) * 255.0 + 0.5) as u8;
            let i = ((y * tw + x) * 4) as usize;
            out[i..i + 4].copy_from_slice(&[g, g, g, 255]);
        }
    }
    Ok((tw, th))
}

/// The whole picture fitted into `side` × `side`, as premultiplied RGBA. Returns its width and height.
pub fn thumbnail(doc: &Document, glass: Option<&Glass>, side: u32, out: &mut [u8]) -> (u32, u32) {
    let image = photocraft_compose::thumbnail(doc, side);
    if let Some(glass) = glass {
        glass.row(image.pixels.as_chunks::<4>().0.iter().map(|c| c.map(|v| f32::from(v) / 255.0)), out.as_chunks_mut::<4>().0);
        return (image.width, image.height);
    }
    premultiply(&image.pixels, out);
    (image.width, image.height)
}

fn premultiply(from: &[u8], to: &mut [u8]) {
    for ([r, g, b, a], o) in from.as_chunks::<4>().0.iter().zip(to.as_chunks_mut::<4>().0) {
        let q = |v: &u8| ((u32::from(*v) * u32::from(*a) + 127) / 255) as u8;
        *o = [q(r), q(g), q(b), *a];
    }
}

/// The colour at one document pixel of the finished picture, as 0..1 RGBA.
pub fn colour_at(doc: &Document, x: i32, y: i32) -> Option<[f32; 4]> {
    let one = Rect::new(x, y, x + 1, y + 1);
    doc.bounds().contains_rect(&one).then(|| photocraft_compose::render(doc, one).get(x, y))
}
