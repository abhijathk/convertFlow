//! The desktop app's built-in downloader. It serves the same small local API as public/helper/convertflow-helper.py
//! on 127.0.0.1:47321, so the Downloader works with nothing else to install: yt-dlp and ffmpeg are fetched into
//! ~/.convertflow/bin on first use (each checked against its published SHA-256), and the folder, tools and pairing
//! code are shared with the script helper.
//!
//! Who may use it: only pages on the convertFlow site (checked by Origin and Host), with the pairing code. The app's
//! own window gets the code directly; the website asks first, and the person at this computer clicks Allow.
//! The page only sends choices (format, quality, trim...), which are checked here and turned into a fixed yt-dlp
//! command line, exactly as in the script helper.

use regex::Regex;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::io::{BufRead, BufReader, Read};
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::{Arc, Mutex, OnceLock};
use std::thread;
use std::time::{Duration, Instant};
use tauri::AppHandle;
use tauri_plugin_dialog::{DialogExt, MessageDialogButtons, MessageDialogKind};

pub const VERSION: &str = "1.2.0";
pub const PORT: u16 = 47321;
const SITE_ORIGINS: [&str; 4] = ["https://convertflow.live", "https://www.convertflow.live", "http://localhost:4321", "http://127.0.0.1:4321"];
/// The app's own window (macOS and Linux use tauri://, Windows uses http(s)://tauri.localhost).
const APP_ORIGINS: [&str; 3] = ["tauri://localhost", "http://tauri.localhost", "https://tauri.localhost"];
const FORMATS: [&str; 13] = ["mp4", "webm", "mkv", "mov", "gif", "mp3", "m4a", "aac", "opus", "ogg", "flac", "wav", "thumb"];
const AUDIO: [&str; 7] = ["mp3", "m4a", "aac", "opus", "ogg", "flac", "wav"];
const LOSSLESS: [&str; 2] = ["flac", "wav"];
const VIDEO: [&str; 4] = ["mp4", "webm", "mkv", "mov"];
const BROWSERS: [&str; 9] = ["", "chrome", "firefox", "safari", "edge", "brave", "chromium", "opera", "vivaldi"];
const WIN: bool = cfg!(windows);

// ---- options: the only way the page can influence the command --------------------------------------------------------
#[derive(Clone, Debug, Default)]
pub struct Opts {
    pub url: String, format: String, quality: String, playlist: bool, items: String, subtitles: bool, sub_langs: String, subs_file: bool,
    thumbnail: bool, metadata: bool, chapters: bool, browser: String, start: String, end: String, name: String, recode: bool,
    rate: String, fast: bool, live: bool, archive: bool, folders: bool,
}

fn re(pat: &str) -> Regex { Regex::new(&format!("^(?:{pat})$")).expect("valid pattern") }
fn b(o: &Value, k: &str) -> bool { o.get(k).map(|v| v.as_bool().unwrap_or(!v.is_null() && v != &json!(0) && v != &json!(""))).unwrap_or(false) }
fn s(o: &Value, k: &str, pat: &str, default: &str) -> Result<String, String> {
    let v = match o.get(k) { Some(Value::String(x)) => x.clone(), Some(Value::Null) | None => default.to_string(), Some(x) => x.to_string() };
    if !v.is_empty() && !re(pat).is_match(&v) { return Err(format!("Bad value for {k}")); }
    Ok(v)
}

pub fn clean_opts(o: &Value) -> Result<Opts, String> {
    let url = o.get("url").and_then(Value::as_str).unwrap_or("").trim().to_string();
    if !re(r#"https?://[^\s"'`<>\\]{3,2000}"#).is_match(&url) { return Err("That is not a web link.".into()); }
    let format = o.get("format").and_then(Value::as_str).unwrap_or("mp4").to_string();
    if !FORMATS.contains(&format.as_str()) { return Err("Unknown format.".into()); }
    let browser = o.get("browser").and_then(Value::as_str).unwrap_or("").to_string();
    if !BROWSERS.contains(&browser.as_str()) { return Err("Unknown browser.".into()); }
    let name: String = Regex::new(r#"[\x00-\x1f"\\/:*?<>|]+"#).unwrap().replace_all(o.get("name").and_then(Value::as_str).unwrap_or(""), "").trim().chars().take(120).collect();
    let quality = s(o, "quality", r"best|\d{2,4}", "best")?;
    Ok(Opts {
        url, format, quality: if quality.is_empty() { "best".into() } else { quality },
        playlist: b(o, "playlist"), items: s(o, "items", r"[0-9,:\- ]{1,60}", "")?,
        subtitles: b(o, "subtitles"), sub_langs: { let l = s(o, "subLangs", r"[A-Za-z0-9.*,\-]{1,60}", "")?; if l.is_empty() { "en.*".into() } else { l } }, subs_file: b(o, "subsFile"),
        thumbnail: b(o, "thumbnail"), metadata: b(o, "metadata"), chapters: b(o, "chapters"),
        browser, start: s(o, "start", r"[0-9:.]{1,12}", "")?, end: s(o, "end", r"[0-9:.]{1,12}", "")?, name,
        recode: b(o, "recode"), rate: s(o, "rate", r"\d{1,5}[KkMm]?", "")?, fast: b(o, "fast"), live: b(o, "live"),
        archive: b(o, "archive"), folders: b(o, "folders"),
    })
}

/// The yt-dlp arguments for cleaned options (without the link, output folder and progress flags). Must match the
/// page (download-cmd.ts) and the script helper; `cargo test` checks it against src/__tests__/fixtures/ytdlp-args.json.
pub fn build_args(o: &Opts) -> Vec<String> {
    let mut a: Vec<String> = vec![];
    let push = |a: &mut Vec<String>, xs: &[&str]| a.extend(xs.iter().map(|x| x.to_string()));
    let h = if o.quality.chars().all(|c| c.is_ascii_digit()) { o.quality.clone() } else { String::new() };
    let cap = if h.is_empty() { String::new() } else { format!("[height<={h}]") };
    let mp4 = format!("bv*{cap}[ext=mp4]+ba[ext=m4a]/b{cap}[ext=mp4]/bv*{cap}+ba/b{cap}/b");
    let f = o.format.as_str();
    if f == "thumb" { push(&mut a, &["--skip-download", "--write-thumbnail", "--convert-thumbnails", "jpg"]); }
    else if f == "mp3" { push(&mut a, &["-x", "--audio-format", "mp3", "--audio-quality"]); a.push(if h.is_empty() { "0".into() } else { format!("{h}K") }); }
    else if AUDIO.contains(&f) {
        push(&mut a, &["-x", "--audio-format", if f == "ogg" { "vorbis" } else { f }]);
        if !LOSSLESS.contains(&f) && !h.is_empty() { a.push("--audio-quality".into()); a.push(format!("{h}K")); }
    }
    else if f == "webm" { a.push("-f".into()); a.push(format!("bv*{cap}[ext=webm]+ba[ext=webm]/b{cap}[ext=webm]/b{cap}/b")); push(&mut a, &["--merge-output-format", "webm"]); }
    else if f == "mkv" { a.push("-f".into()); a.push(format!("bv*{cap}+ba/b{cap}/b")); push(&mut a, &["--merge-output-format", "mkv"]); }
    else if f == "mov" { a.push("-f".into()); a.push(mp4.clone()); push(&mut a, &["--merge-output-format", "mp4", "--remux-video", "mov"]); }
    else if f == "gif" { a.push("-f".into()); a.push(format!("bv*{cap}[ext=mp4]/bv*{cap}/b{cap}/b")); push(&mut a, &["--recode-video", "gif"]); }
    else { a.push("-f".into()); a.push(mp4); push(&mut a, &["--merge-output-format", "mp4"]); }
    a.push(if o.playlist { "--yes-playlist" } else { "--no-playlist" }.into());
    if o.playlist && !o.items.is_empty() { a.push("--playlist-items".into()); a.push(o.items.replace(' ', "")); }
    let video = VIDEO.contains(&f);
    if o.subtitles && video {
        push(&mut a, &["--write-subs", "--write-auto-subs", "--sub-langs"]); a.push(o.sub_langs.clone());
        if o.subs_file { push(&mut a, &["--convert-subs", "srt"]) } else { a.push("--embed-subs".into()) }
    }
    if o.thumbnail && f != "thumb" { a.push("--embed-thumbnail".into()); }
    if o.metadata { a.push("--embed-metadata".into()); }
    if o.chapters && video { a.push("--embed-chapters".into()); }
    if o.recode && video { push(&mut a, &["--recode-video", "mp4"]); }
    if !o.browser.is_empty() { a.push("--cookies-from-browser".into()); a.push(o.browser.clone()); }
    if !o.start.is_empty() || !o.end.is_empty() { a.push("--download-sections".into()); a.push(format!("*{}-{}", if o.start.is_empty() { "0" } else { &o.start }, if o.end.is_empty() { "inf" } else { &o.end })); }
    if !o.rate.is_empty() { a.push("--limit-rate".into()); a.push(o.rate.clone()); }
    if o.fast { push(&mut a, &["-N", "4"]); }
    if o.live { a.push("--live-from-start".into()); }
    a
}

fn out_template(o: &Opts) -> String {
    format!("{}{} [%(id)s].%(ext)s", if o.folders { "%(uploader)s/" } else { "" }, if o.name.is_empty() { "%(title)s" } else { &o.name })
}

// ---- places and programs ----------------------------------------------------------------------------------------------
fn home() -> PathBuf { PathBuf::from(std::env::var(if WIN { "USERPROFILE" } else { "HOME" }).unwrap_or_else(|_| ".".into())) }
fn config() -> PathBuf { home().join(".convertflow") }
fn bin() -> PathBuf { config().join("bin") }
fn exe(name: &str) -> String { if WIN { format!("{name}.exe") } else { name.to_string() } }
fn which(name: &str) -> Option<PathBuf> {
    std::env::var_os("PATH").and_then(|p| std::env::split_paths(&p).map(|d| d.join(exe(name))).find(|f| f.is_file()))
        // apps opened from the Finder do not get the shell's PATH, so also look where Homebrew installs
        .or_else(|| ["/opt/homebrew/bin", "/usr/local/bin"].iter().map(|d| Path::new(d).join(name)).find(|f| !WIN && f.is_file()))
}
fn find(name: &str) -> Option<PathBuf> { let own = bin().join(exe(name)); if own.is_file() { Some(own) } else { which(name) } }
fn command(program: &Path) -> Command {
    #[allow(unused_mut)] // only Windows sets flags on it
    let mut c = Command::new(program);
    #[cfg(windows)] { use std::os::windows::process::CommandExt; c.creation_flags(0x0800_0000); } // no console window
    c
}
fn version_of(p: &Path, flag: &str) -> Option<String> {
    let out = command(p).arg(flag).output().ok()?;
    String::from_utf8_lossy(&out.stdout).lines().next().map(|l| l.trim().to_string())
}

fn fetch(url: &str, limit: u64) -> Result<(String, Vec<u8>), String> {
    let r = ureq::get(url).set("User-Agent", &format!("convertflow-app/{VERSION}")).timeout(Duration::from_secs(900)).call().map_err(|e| format!("Download failed: {e}"))?;
    let final_url = r.get_url().to_string();
    let mut data = vec![];
    r.into_reader().take(limit).read_to_end(&mut data).map_err(|e| format!("Download failed: {e}"))?;
    Ok((final_url, data))
}
fn sha256(data: &[u8]) -> String { Sha256::digest(data).iter().map(|x| format!("{x:02x}")).collect() }
fn write_exe(path: &Path, data: &[u8]) -> Result<(), String> {
    std::fs::write(path, data).map_err(|e| e.to_string())?;
    #[cfg(unix)] { use std::os::unix::fs::PermissionsExt; let _ = std::fs::set_permissions(path, std::fs::Permissions::from_mode(0o755)); }
    Ok(())
}

pub fn install_ytdlp() -> Result<(), String> {
    let arm = std::env::consts::ARCH == "aarch64";
    let asset = if WIN { "yt-dlp.exe" } else if cfg!(target_os = "macos") { "yt-dlp_macos" } else if arm { "yt-dlp_linux_aarch64" } else { "yt-dlp_linux" };
    let base = "https://github.com/yt-dlp/yt-dlp/releases/latest/download/";
    std::fs::create_dir_all(bin()).map_err(|e| e.to_string())?;
    let (_, data) = fetch(&format!("{base}{asset}"), 200 << 20)?;
    let (_, sums) = fetch(&format!("{base}SHA2-256SUMS"), 1 << 20)?;
    let sums = String::from_utf8_lossy(&sums);
    let want = sums.lines().find(|l| l.trim().ends_with(&format!(" {asset}")) || l.trim().ends_with(&format!("*{asset}"))).and_then(|l| l.split_whitespace().next()).unwrap_or("");
    if want.is_empty() || want != sha256(&data) { return Err("The yt-dlp download did not match its published checksum, so it was not installed.".into()); }
    write_exe(&bin().join(exe("yt-dlp")), &data)
}

pub fn install_ffmpeg() -> Result<(), String> {
    let arm = std::env::consts::ARCH == "aarch64";
    std::fs::create_dir_all(bin()).map_err(|e| e.to_string())?;
    if cfg!(target_os = "macos") {
        // Martin Riedl's static macOS builds; each zip has a .sha256 beside it
        for tool in ["ffmpeg", "ffprobe"] {
            let (final_url, data) = fetch(&format!("https://ffmpeg.martin-riedl.de/redirect/latest/macos/{}/release/{tool}.zip", if arm { "arm64" } else { "amd64" }), 300 << 20)?;
            let (_, want) = fetch(&format!("{final_url}.sha256"), 4096)?;
            if String::from_utf8_lossy(&want).split_whitespace().next() != Some(sha256(&data).as_str()) { return Err(format!("The {tool} download did not match its published checksum, so it was not installed.")); }
            let mut z = zip::ZipArchive::new(std::io::Cursor::new(data)).map_err(|e| e.to_string())?;
            let idx = (0..z.len()).find(|&i| z.by_index(i).map(|f| f.name().trim_end_matches('/').rsplit('/').next() == Some(tool)).unwrap_or(false)).ok_or("ffmpeg archive was empty")?;
            let mut buf = vec![]; z.by_index(idx).map_err(|e| e.to_string())?.read_to_end(&mut buf).map_err(|e| e.to_string())?;
            write_exe(&bin().join(tool), &buf)?;
        }
        return Ok(());
    }
    // the yt-dlp project's FFmpeg builds for Windows and Linux, with a checksums.sha256 list
    let asset = if WIN { "ffmpeg-master-latest-win64-gpl.zip".to_string() } else { format!("ffmpeg-master-latest-linux{}-gpl.tar.xz", if arm { "arm64" } else { "64" }) };
    let base = "https://github.com/yt-dlp/FFmpeg-Builds/releases/latest/download/";
    let (_, data) = fetch(&format!("{base}{asset}"), 600 << 20)?;
    let (_, sums) = fetch(&format!("{base}checksums.sha256"), 1 << 20)?;
    let sums = String::from_utf8_lossy(&sums);
    let want = sums.lines().find(|l| l.trim().ends_with(asset.as_str())).and_then(|l| l.split_whitespace().next()).unwrap_or("");
    if want.is_empty() || want != sha256(&data) { return Err("The ffmpeg download did not match its published checksum, so it was not installed.".into()); }
    let wanted = [exe("ffmpeg"), exe("ffprobe")];
    if WIN {
        let mut z = zip::ZipArchive::new(std::io::Cursor::new(data)).map_err(|e| e.to_string())?;
        for i in 0..z.len() {
            let mut f = z.by_index(i).map_err(|e| e.to_string())?;
            let (name, full) = (f.name().rsplit('/').next().unwrap_or("").to_string(), f.name().to_string());
            if wanted.contains(&name) && full.contains("/bin/") { let mut buf = vec![]; f.read_to_end(&mut buf).map_err(|e| e.to_string())?; write_exe(&bin().join(&name), &buf)?; }
        }
    } else {
        let mut t = tar::Archive::new(xz2::read::XzDecoder::new(std::io::Cursor::new(data)));
        for entry in t.entries().map_err(|e| e.to_string())? {
            let mut e = entry.map_err(|e| e.to_string())?;
            let full = e.path().map_err(|e| e.to_string())?.to_string_lossy().to_string();
            let name = full.rsplit('/').next().unwrap_or("").to_string();
            if wanted.contains(&name) && full.contains("/bin/") { let mut buf = vec![]; e.read_to_end(&mut buf).map_err(|e| e.to_string())?; write_exe(&bin().join(&name), &buf)?; }
        }
    }
    Ok(())
}

// ---- jobs -------------------------------------------------------------------------------------------------------------
#[derive(Default)]
struct Job { id: String, opts: Opts, status: String, percent: f64, speed: Option<f64>, eta: Option<f64>, files: Vec<String>, item: String, error: String, log: Vec<String>, child: Option<Child> }
impl Job {
    fn public(&self) -> Value {
        json!({ "id": self.id, "status": self.status, "percent": (self.percent * 10.0).round() / 10.0, "speed": self.speed, "eta": self.eta, "files": self.files,
                "item": self.item, "error": self.error, "log": self.log.iter().rev().take(6).rev().collect::<Vec<_>>(), "url": self.opts.url })
    }
}
type Jobs = Arc<Mutex<Vec<Job>>>;
fn with_job<T>(jobs: &Jobs, id: &str, f: impl FnOnce(&mut Job) -> T) -> Option<T> { jobs.lock().ok()?.iter_mut().find(|j| j.id == id).map(f) }
static SETUP: Mutex<()> = Mutex::new(());

fn run_job(jobs: Jobs, id: String, out_dir: PathBuf) {
    let set = |f: &dyn Fn(&mut Job)| { with_job(&jobs, &id, |j| f(j)); };
    // first use: fetch the tools (one at a time, even with several downloads queued)
    {
        let _guard = SETUP.lock();
        if find("yt-dlp").is_none() {
            set(&|j| j.item = "Setting up the downloader (one time)…".into());
            if let Err(e) = install_ytdlp() { set(&|j| { j.status = "error".into(); j.error = e.clone(); }); return; }
        }
        if find("ffmpeg").is_none() {
            set(&|j| j.item = "Getting the converter (one time, about 80 MB)…".into());
            if let Err(e) = install_ffmpeg() { set(&|j| j.log.push(format!("WARNING: ffmpeg could not be installed ({e}); converting may fail."))); }
        }
    }
    let Some(ytdlp) = find("yt-dlp") else { return };
    let opts = match with_job(&jobs, &id, |j| j.opts.clone()) { Some(o) => o, None => return };
    let mut args: Vec<String> = ["--no-colors", "--newline", "--progress", "--no-warnings"].iter().map(|s| s.to_string()).collect();
    args.extend(["-P".into(), out_dir.to_string_lossy().to_string(), "-o".into(), out_template(&opts)]);
    args.extend(["--progress-template".into(), "download:CFP %(progress.downloaded_bytes)s %(progress.total_bytes)s %(progress.total_bytes_estimate)s %(progress.speed)s %(progress.eta)s".into()]);
    args.extend(["--print".into(), "after_move:CFFILE:%(filepath)s".into(), "--no-simulate".into(), if WIN { "--windows-filenames" } else { "--no-windows-filenames" }.into()]);
    if opts.archive { args.extend(["--download-archive".into(), out_dir.join("downloaded.txt").to_string_lossy().to_string()]); }
    if let Some(ff) = find("ffmpeg") { args.extend(["--ffmpeg-location".into(), ff.parent().unwrap_or(Path::new(".")).to_string_lossy().to_string()]); }
    args.extend(build_args(&opts)); args.push("--".into()); args.push(opts.url.clone());
    let _ = std::fs::create_dir_all(&out_dir);
    let mut child = match command(&ytdlp).args(&args).stdout(Stdio::piped()).stderr(Stdio::piped()).spawn() {
        Ok(c) => c, Err(e) => { set(&|j| { j.status = "error".into(); j.error = e.to_string(); }); return; }
    };
    let (stdout, stderr) = (child.stdout.take(), child.stderr.take());
    set(&|j| { if j.status != "cancelled" { j.status = "downloading".into(); j.item.clear(); } });
    with_job(&jobs, &id, |j| j.child = Some(child));
    if let Some(err) = stderr {
        let (jobs2, id2) = (jobs.clone(), id.clone());
        thread::spawn(move || for line in BufReader::new(err).lines().map_while(Result::ok) { if line.starts_with("ERROR") || line.starts_with("WARNING") { with_job(&jobs2, &id2, |j| j.log.push(line.chars().take(200).collect())); } });
    }
    for line in BufReader::new(stdout.expect("piped")).lines().map_while(Result::ok) {
        let line = line.trim_end().to_string();
        set(&|j| {
            if let Some(rest) = line.strip_prefix("CFP ") {
                let p: Vec<Option<f64>> = rest.split_whitespace().map(|x| x.parse().ok()).collect();
                let g = |i: usize| p.get(i).copied().flatten();
                if let (Some(done), Some(t)) = (g(0), g(1).or(g(2))) { if t > 0.0 { j.percent = (done / t * 100.0).min(99.9); } }
                j.speed = g(3); j.eta = g(4);
            } else if let Some(f) = line.strip_prefix("CFFILE:") { j.files.push(f.to_string()); j.percent = 100.0; }
            else if let Some(x) = line.strip_prefix("[download] Downloading item") { j.item = format!("item{x}"); }
            else if ["[Merger]", "[ExtractAudio]", "[VideoConvertor]", "[VideoRemuxer]", "[EmbedSubtitle]"].iter().any(|p| line.starts_with(p)) { j.status = "processing".into(); j.log.push(line.chars().take(160).collect()); }
            else if line.starts_with("ERROR") || line.starts_with("WARNING") { j.log.push(line.chars().take(200).collect()); }
        });
    }
    let code = with_job(&jobs, &id, |j| j.child.take()).flatten().and_then(|mut c| c.wait().ok()).map(|s| s.success());
    set(&|j| {
        if j.status == "cancelled" { return; }
        if code == Some(true) { j.status = "done".into(); j.percent = 100.0; }
        else { j.status = "error".into(); j.error = j.log.iter().rev().find(|l| l.starts_with("ERROR")).map(|l| l.replacen("ERROR: ", "", 1)).unwrap_or_else(|| "yt-dlp stopped with an error.".into()); }
    });
}

// ---- pairing ----------------------------------------------------------------------------------------------------------
fn load_token() -> String {
    let p = config().join("pairing-code");
    if let Ok(t) = std::fs::read_to_string(&p) { let t = t.trim().to_string(); if re(r"[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}").is_match(&t) { return t; } }
    use rand::Rng;
    let alpha: Vec<char> = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789".chars().collect();
    let mut rng = rand::rngs::OsRng;
    let t = (0..3).map(|_| (0..4).map(|_| alpha[rng.gen_range(0..alpha.len())]).collect::<String>()).collect::<Vec<_>>().join("-");
    let _ = std::fs::create_dir_all(config());
    let _ = std::fs::write(&p, &t);
    #[cfg(unix)] { use std::os::unix::fs::PermissionsExt; let _ = std::fs::set_permissions(&p, std::fs::Permissions::from_mode(0o600)); }
    t
}

/// Asks the person at this computer whether a site may connect (the app shows a dialog; tests answer directly).
type Ask = Box<dyn Fn(&str) -> bool + Send + Sync>;
struct State { ask: Ask, token: String, out_dir: PathBuf, jobs: Jobs, asking: Mutex<()>, deny_until: Mutex<Option<Instant>> }

fn ask_allow(app: &AppHandle, origin: &str) -> bool {
    let site = origin.trim_start_matches("https://").trim_start_matches("http://");
    app.dialog()
        .message(format!("{site} wants to use convertFlow’s downloader on this computer.\n\nAllow it?"))
        .title("convertFlow")
        .kind(MessageDialogKind::Warning)
        .buttons(MessageDialogButtons::OkCancelCustom("Allow".into(), "Deny".into()))
        .blocking_show()
}

// ---- the local web server ---------------------------------------------------------------------------------------------
fn header<'a>(rq: &'a tiny_http::Request, name: &'static str) -> Option<&'a str> {
    rq.headers().iter().find(|h| h.field.equiv(name)).map(|h| h.value.as_str())
}

fn respond(rq: tiny_http::Request, code: u16, body: Value, origin: Option<String>) {
    let text = body.to_string();
    let mut r = tiny_http::Response::from_string(text).with_status_code(code)
        .with_header(tiny_http::Header::from_bytes("Content-Type", "application/json; charset=utf-8").unwrap())
        .with_header(tiny_http::Header::from_bytes("Cache-Control", "no-store").unwrap());
    if let Some(o) = origin.filter(|o| SITE_ORIGINS.contains(&o.as_str()) || APP_ORIGINS.contains(&o.as_str())) {
        for (k, v) in [("Access-Control-Allow-Origin", o.as_str()), ("Vary", "Origin"), ("Access-Control-Allow-Headers", "Content-Type, X-CF-Token"), ("Access-Control-Allow-Methods", "GET, POST, OPTIONS"), ("Access-Control-Allow-Private-Network", "true")] {
            r = r.with_header(tiny_http::Header::from_bytes(k, v).unwrap());
        }
    }
    let _ = rq.respond(r);
}

fn handle(st: &State, mut rq: tiny_http::Request) {
    let origin = header(&rq, "Origin").map(str::to_string);
    let host_ok = header(&rq, "Host").map(|h| matches!(h.split(':').next(), Some("127.0.0.1") | Some("localhost"))).unwrap_or(false);
    let origin_ok = origin.as_deref().map(|o| SITE_ORIGINS.contains(&o) || APP_ORIGINS.contains(&o)).unwrap_or(true);
    if !host_ok || !origin_ok { return respond(rq, 403, json!({"error": "This page is not allowed to use the helper."}), origin); }
    let method = rq.method().as_str().to_string();
    let path = rq.url().split('?').next().unwrap_or("").to_string();
    if method == "OPTIONS" { return respond(rq, 204, json!({}), origin); }
    let authed = header(&rq, "X-CF-Token").map(|t| t.as_bytes().len() == st.token.len() && t.bytes().zip(st.token.bytes()).fold(0u8, |a, (x, y)| a | (x ^ y)) == 0).unwrap_or(false);
    let body = |rq: &mut tiny_http::Request| -> Result<Value, String> {
        let mut buf = String::new();
        rq.as_reader().take(20_000).read_to_string(&mut buf).map_err(|_| "Too large.".to_string())?;
        if buf.trim().is_empty() { Ok(json!({})) } else { serde_json::from_str(&buf).map_err(|e| e.to_string()) }
    };
    if path == "/" { return respond(rq, 200, json!({"ok": true, "message": "convertFlow downloader is running."}), origin); }
    if path == "/ping" {
        let mut v = json!({"ok": true, "name": "convertflow-helper", "kind": "app", "version": VERSION, "needsToken": true});
        if authed {
            let y = find("yt-dlp");
            v["paired"] = json!(true); v["ytdlp"] = json!(y.as_deref().and_then(|p| version_of(p, "--version")).unwrap_or_else(|| "installs on first download".into()));
            v["ffmpeg"] = json!(find("ffmpeg").is_some()); v["dir"] = json!(st.out_dir.to_string_lossy()); v["os"] = json!(std::env::consts::OS);
        }
        return respond(rq, 200, v, origin);
    }
    if path == "/pair" && method == "POST" {
        let Some(o) = origin.clone() else { return respond(rq, 403, json!({"error": "Pairing must come from the convertFlow page."}), origin) };
        // the app's own window is trusted; the website asks the person at this computer first
        if APP_ORIGINS.contains(&o.as_str()) { return respond(rq, 200, json!({"code": st.token}), origin); }
        let Ok(_one) = st.asking.try_lock() else { return respond(rq, 409, json!({"error": "A connection request is already waiting for an answer on this computer."}), origin) };
        if st.deny_until.lock().map(|d| d.map(|t| Instant::now() < t).unwrap_or(false)).unwrap_or(false) { return respond(rq, 429, json!({"error": "The last request was denied. Wait a moment before trying again."}), origin); }
        if (st.ask)(&o) { return respond(rq, 200, json!({"code": st.token}), origin); }
        if let Ok(mut d) = st.deny_until.lock() { *d = Some(Instant::now() + Duration::from_secs(15)); }
        return respond(rq, 403, json!({"error": "Not allowed. Click Allow in convertFlow on this computer, or enter the pairing code."}), origin);
    }
    if !authed { return respond(rq, 401, json!({"error": "Pairing code needed."}), origin); }
    if path == "/info" && method == "POST" {
        let o = match body(&mut rq).and_then(|v| { let mut v = v; v["format"] = json!("mp4"); clean_opts(&v) }) { Ok(o) => o, Err(e) => return respond(rq, 400, json!({"error": e}), origin) };
        let ytdlp = match find("yt-dlp") { Some(p) => p, None => { let _g = SETUP.lock(); if let Err(e) = install_ytdlp() { return respond(rq, 400, json!({"error": e}), origin); } match find("yt-dlp") { Some(p) => p, None => return respond(rq, 400, json!({"error": "yt-dlp could not be set up."}), origin) } } };
        let out = command(&ytdlp).args(["-J", "--no-warnings", "--no-playlist", "--", &o.url]).output();
        return match out {
            Ok(r) if r.status.success() => match serde_json::from_slice::<Value>(&r.stdout) { Ok(v) => respond(rq, 200, v, origin), Err(_) => respond(rq, 400, json!({"error": "yt-dlp gave an unreadable answer."}), origin) },
            Ok(r) => { let e = String::from_utf8_lossy(&r.stderr); respond(rq, 400, json!({"error": e.lines().last().unwrap_or("yt-dlp could not read that link.").replace("ERROR: ", "")}), origin) }
            Err(e) => respond(rq, 400, json!({"error": e.to_string()}), origin),
        };
    }
    if path == "/download" && method == "POST" {
        let o = match body(&mut rq).and_then(|v| clean_opts(&v)) { Ok(o) => o, Err(e) => return respond(rq, 400, json!({"error": e}), origin) };
        let id: String = { use rand::Rng; let mut r = rand::rngs::OsRng; (0..10).map(|_| format!("{:x}", r.gen_range(0..16))).collect() };
        {
            let mut jobs = st.jobs.lock().unwrap();
            if jobs.iter().filter(|j| ["starting", "downloading", "processing"].contains(&j.status.as_str())).count() >= 3 { drop(jobs); return respond(rq, 429, json!({"error": "Three downloads are already running. Wait for one to finish."}), origin); }
            jobs.push(Job { id: id.clone(), opts: o, status: "starting".into(), ..Default::default() });
            let n = jobs.len(); if n > 50 { jobs.drain(0..n - 50); }
        }
        let (jobs, out_dir, id2) = (st.jobs.clone(), st.out_dir.clone(), id.clone());
        thread::spawn(move || run_job(jobs, id2, out_dir));
        let v = with_job(&st.jobs, &id, |j| j.public()).unwrap_or(json!({}));
        return respond(rq, 200, v, origin);
    }
    if let Some(rest) = path.strip_prefix("/jobs/") {
        let (id, cancel) = match rest.strip_suffix("/cancel") { Some(i) => (i.to_string(), true), None => (rest.to_string(), false) };
        let v = with_job(&st.jobs, &id, |j| {
            if cancel && method == "POST" { j.status = "cancelled".into(); if let Some(c) = j.child.as_mut() { let _ = c.kill(); } }
            j.public()
        });
        return match v { Some(v) => respond(rq, 200, v, origin), None => respond(rq, 404, json!({"error": "No such download."}), origin) };
    }
    if path == "/jobs" { let v: Vec<Value> = st.jobs.lock().map(|j| j.iter().map(Job::public).collect()).unwrap_or_default(); return respond(rq, 200, json!(v), origin); }
    if path == "/open" && method == "POST" {
        let file = body(&mut rq).ok().and_then(|v| v.get("file").and_then(Value::as_str).map(PathBuf::from));
        let dir = st.out_dir.canonicalize().unwrap_or(st.out_dir.clone());
        let target = file.and_then(|f| f.canonicalize().ok()).filter(|f| f.is_file() && f.starts_with(&dir));
        let _ = std::fs::create_dir_all(&dir);
        let _ = if cfg!(target_os = "macos") { match &target { Some(f) => Command::new("open").arg("-R").arg(f).spawn(), None => Command::new("open").arg(&dir).spawn() } }
            else if WIN { match &target { Some(f) => Command::new("explorer").arg(format!("/select,{}", f.display())).spawn(), None => Command::new("explorer").arg(&dir).spawn() } }
            else { Command::new("xdg-open").arg(target.as_ref().and_then(|f| f.parent()).unwrap_or(&dir)).spawn() };
        return respond(rq, 200, json!({"ok": true}), origin);
    }
    if path == "/update" && method == "POST" {
        let own = bin().join(exe("yt-dlp"));
        if !own.is_file() { return respond(rq, 200, json!({"message": if find("yt-dlp").is_some() { "yt-dlp came from your system. Update it with: yt-dlp -U (or your package manager)." } else { "yt-dlp installs itself on the first download." }}), origin); }
        let out = command(&own).arg("-U").output().map(|r| String::from_utf8_lossy(if r.stdout.is_empty() { &r.stderr } else { &r.stdout }).to_string()).unwrap_or_default();
        let tail: String = out.trim().chars().rev().take(300).collect::<Vec<_>>().into_iter().rev().collect();
        return respond(rq, 200, json!({"message": tail}), origin);
    }
    respond(rq, 404, json!({"error": "Not found."}), origin)
}

static STARTED: OnceLock<bool> = OnceLock::new();

/// Starts the local server in the background. If another helper already uses the port (for example the script
/// helper), the page simply talks to that one instead.
pub fn start(app: AppHandle) {
    if STARTED.set(true).is_err() { return; }
    if let Err(e) = serve(PORT, Box::new(move |origin| ask_allow(&app, origin))) {
        eprintln!("convertFlow downloader: port {PORT} is busy ({e}); using the helper already running there.");
    }
}

fn serve(port: u16, ask: Ask) -> Result<(), String> {
    let server = tiny_http::Server::http(("127.0.0.1", port)).map_err(|e| e.to_string())?;
    let st = Arc::new(State { ask, token: load_token(), out_dir: home().join("Downloads").join("convertFlow"), jobs: Arc::new(Mutex::new(vec![])), asking: Mutex::new(()), deny_until: Mutex::new(None) });
    thread::spawn(move || for rq in server.incoming_requests() { let st = st.clone(); thread::spawn(move || handle(&st, rq)); });
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn matches_the_page_and_the_script_helper() {
        let cases: Value = serde_json::from_str(include_str!("../../src/__tests__/fixtures/ytdlp-args.json")).unwrap();
        for c in cases.as_array().unwrap() {
            let mut o = c["opts"].clone(); o["url"] = json!("https://example.com/v");
            let got = build_args(&clean_opts(&o).unwrap());
            let want: Vec<String> = c["args"].as_array().unwrap().iter().map(|x| x.as_str().unwrap().to_string()).collect();
            assert_eq!(got, want, "case {}", c["opts"]);
        }
    }
    fn call(port: u16, method: &str, path: &str, origin: Option<&str>, token: Option<&str>) -> (u16, Value) {
        let mut r = ureq::request(method, &format!("http://127.0.0.1:{port}{path}"));
        if let Some(o) = origin { r = r.set("Origin", o); }
        if let Some(t) = token { r = r.set("X-CF-Token", t); }
        let res = if method == "POST" { r.send_string("{}") } else { r.call() };
        match res { Ok(x) => (x.status(), serde_json::from_str(&x.into_string().unwrap_or_default()).unwrap_or(json!({}))), Err(ureq::Error::Status(c, x)) => (c, serde_json::from_str(&x.into_string().unwrap_or_default()).unwrap_or(json!({}))), Err(e) => panic!("{e}") }
    }
    #[test]
    fn serves_the_helper_api_safely() {
        let tmp = std::env::temp_dir().join(format!("cf-dl-test-{}", std::process::id()));
        std::env::set_var(if WIN { "USERPROFILE" } else { "HOME" }, &tmp);
        let allow = Arc::new(Mutex::new(false)); let a2 = allow.clone();
        serve(47390, Box::new(move |_| *a2.lock().unwrap())).unwrap();
        thread::sleep(Duration::from_millis(200));
        let site = Some("https://convertflow.live");
        assert_eq!(call(47390, "GET", "/ping", site, None).1["version"], json!(VERSION));
        assert_eq!(call(47390, "GET", "/ping", Some("https://evil.example"), None).0, 403);
        assert_eq!(call(47390, "POST", "/download", site, Some("WRONG-CODE-0000")).0, 401);
        // the website is asked first: denied, then a cool-down, then allowed
        assert_eq!(call(47390, "POST", "/pair", site, None).0, 403);
        assert_eq!(call(47390, "POST", "/pair", site, None).0, 429);
        // the app's own window is trusted without asking
        let (c, v) = call(47390, "POST", "/pair", Some("tauri://localhost"), None);
        assert_eq!(c, 200);
        let code = v["code"].as_str().unwrap().to_string();
        assert_eq!(call(47390, "GET", "/ping", site, Some(&code)).1["paired"], json!(true));
        assert_eq!(call(47390, "GET", "/jobs/0123456789", site, Some(&code)).0, 404);
        *allow.lock().unwrap() = true;
        let _ = std::fs::remove_dir_all(&tmp);
    }
    #[test]
    fn rejects_bad_input() {
        assert!(clean_opts(&json!({"url": "file:///etc/passwd"})).is_err());
        assert!(clean_opts(&json!({"url": "https://a.b/c", "format": "exe"})).is_err());
        assert!(clean_opts(&json!({"url": "https://a.b/c", "rate": "1; rm -rf"})).is_err());
        assert_eq!(clean_opts(&json!({"url": "https://a.b/c", "name": "../../x:y"})).unwrap().name, "....xy");
    }
}
