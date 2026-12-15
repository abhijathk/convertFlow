#[cfg(not(target_arch = "wasm32"))]
fn main() -> eframe::Result<()> {
    use eframe::egui;

    let mut shot: Option<String> = None;
    let mut files: Vec<String> = Vec::new();
    let mut args = std::env::args().skip(1);
    while let Some(a) = args.next() {
        if a == "--screenshot" {
            shot = args.next();
        } else if !a.starts_with("--") {
            files.push(a);
        }
    }

    let mut viewport = egui::ViewportBuilder::default().with_inner_size([1100.0, 720.0]).with_min_inner_size([520.0, 320.0]).with_title("Notepad Clone");
    let mut options = eframe::NativeOptions::default();
    if shot.is_some() {
        // A check must never take focus from the person's own work.
        viewport = viewport.with_active(false);
        #[cfg(windows)]
        {
            viewport = viewport.with_window_level(egui::WindowLevel::AlwaysOnBottom);
        }
        #[cfg(target_os = "macos")]
        {
            options.event_loop_builder = Some(Box::new(|builder| {
                use winit::platform::macos::EventLoopBuilderExtMacOS;
                builder.with_activate_ignoring_other_apps(false);
            }));
        }
    }
    options.viewport = viewport;
    options.persist_window = shot.is_none();

    eframe::run_native("Notepad Clone", options, Box::new(move |cc| Ok(Box::new(notepad_clone::NotepadApp::new(cc, shot, files)))))
}

#[cfg(target_arch = "wasm32")]
fn main() {}
