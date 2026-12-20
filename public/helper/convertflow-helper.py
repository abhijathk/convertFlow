#!/usr/bin/env python3
"""convertFlow helper: lets the convertFlow Video tab use yt-dlp on THIS computer.

Easiest:  macOS / Linux   curl -fsSL https://convertflow.live/helper/install.sh | sh
          Windows         irm https://convertflow.live/helper/install.ps1 | iex
That installs this file, yt-dlp and ffmpeg into ~/.convertflow, starts the helper at login and connects the
Downloader by itself. By hand:  python3 convertflow-helper.py --install   (or run it without options to start it).
Remove it with:  python3 ~/.convertflow/convertflow-helper.py --uninstall

What it does
  * listens on 127.0.0.1 only (never on your network), and answers only the convertFlow page and a pairing code;
  * reads a video's real formats and downloads it with yt-dlp, with a progress bar in the page;
  * saves files to ~/Downloads/convertFlow (change it with --dir).
What it never does
  * run anything the page sends as a command: the page sends choices (format, quality, trim...) that are checked
    here and turned into a fixed yt-dlp command line;
  * accept links other than http(s); upload files; or contact anyone except the site you ask it to download from
    (and, only while installing, GitHub for yt-dlp and ffmpeg, or ffmpeg.martin-riedl.de for ffmpeg on macOS).
Pairing: the page proves it is allowed with a code. Pressing Connect in the Downloader asks you on this computer
("Allow convertflow.live to use the helper?"); only when you click Allow does the page get the code. Where no
dialog can be shown (Linux without zenity or kdialog), the page may fetch it once in the ten minutes after setup.
Only download what you made, have permission to use, or that is licensed for download.
"""
import argparse, hashlib, json, os, platform, re, secrets, shutil, subprocess, sys, threading, time, urllib.request, uuid
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

VERSION = '1.2.0'
PORT = 47321
HOME = os.path.expanduser('~')
CONFIG = os.path.join(HOME, '.convertflow')
BIN = os.path.join(CONFIG, 'bin')
DEFAULT_ORIGINS = ['https://convertflow.live', 'https://www.convertflow.live', 'http://localhost:4321', 'http://127.0.0.1:4321']
BROWSERS = ['', 'chrome', 'firefox', 'safari', 'edge', 'brave', 'chromium', 'opera', 'vivaldi']
FORMATS = ['mp4', 'webm', 'mkv', 'mov', 'gif', 'mp3', 'm4a', 'aac', 'opus', 'ogg', 'flac', 'wav', 'thumb']
AUDIO = ['mp3', 'm4a', 'aac', 'opus', 'ogg', 'flac', 'wav']
LOSSLESS = ['flac', 'wav']
VIDEO = ['mp4', 'webm', 'mkv', 'mov']
IS_WIN = platform.system() == 'Windows'
SITE = 'https://convertflow.live'
PAIR_WINDOW = 600


# ---- yt-dlp options: the only way the page can influence the command ----------------------------------------------
def _bool(o, k): return bool(o.get(k))
def _str(o, k, pat, default=''):
    v = str(o.get(k, default) or '')
    if v and not re.fullmatch(pat, v): raise ValueError(f'Bad value for {k}')
    return v

def clean_opts(o):
    url = str(o.get('url', '')).strip()
    if not re.fullmatch(r'https?://[^\s"\'`<>\\]{3,2000}', url): raise ValueError('That is not a web link.')
    fmt = str(o.get('format', 'mp4'))
    if fmt not in FORMATS: raise ValueError('Unknown format.')
    browser = str(o.get('browser', '') or '')
    if browser not in BROWSERS: raise ValueError('Unknown browser.')
    name = re.sub(r'[\x00-\x1f"\\/:*?<>|]+', '', str(o.get('name', '') or '')).strip()[:120]
    return {
        'url': url, 'format': fmt, 'quality': _str(o, 'quality', r'best|\d{2,4}', 'best') or 'best',
        'playlist': _bool(o, 'playlist'), 'items': _str(o, 'items', r'[0-9,:\- ]{1,60}'),
        'subtitles': _bool(o, 'subtitles'), 'subLangs': _str(o, 'subLangs', r'[A-Za-z0-9.*,\-]{1,60}') or 'en.*', 'subsFile': _bool(o, 'subsFile'),
        'thumbnail': _bool(o, 'thumbnail'), 'metadata': _bool(o, 'metadata'), 'chapters': _bool(o, 'chapters'),
        'browser': browser, 'start': _str(o, 'start', r'[0-9:.]{1,12}'), 'end': _str(o, 'end', r'[0-9:.]{1,12}'), 'name': name,
        'recode': _bool(o, 'recode'), 'rate': _str(o, 'rate', r'\d{1,5}[KkMm]?'), 'fast': _bool(o, 'fast'), 'live': _bool(o, 'live'),
        'archive': _bool(o, 'archive'), 'folders': _bool(o, 'folders'),
    }

def build_args(o):
    """The yt-dlp arguments for cleaned options (without the link, output folder and progress flags)."""
    a = []
    h = o['quality'] if o['quality'].isdigit() else ''
    cap = f'[height<={h}]' if h else ''
    if o['format'] == 'thumb':
        a += ['--skip-download', '--write-thumbnail', '--convert-thumbnails', 'jpg']
    elif o['format'] == 'mp3':
        a += ['-x', '--audio-format', 'mp3', '--audio-quality', (o['quality'] + 'K') if o['quality'].isdigit() else '0']
    elif o['format'] in AUDIO:
        a += ['-x', '--audio-format', 'vorbis' if o['format'] == 'ogg' else o['format']]
        if o['format'] not in LOSSLESS and o['quality'].isdigit(): a += ['--audio-quality', o['quality'] + 'K']
    elif o['format'] == 'webm':
        a += ['-f', f'bv*{cap}[ext=webm]+ba[ext=webm]/b{cap}[ext=webm]/b{cap}/b', '--merge-output-format', 'webm']
    elif o['format'] == 'mkv':
        a += ['-f', f'bv*{cap}+ba/b{cap}/b', '--merge-output-format', 'mkv']
    elif o['format'] == 'mov':
        a += ['-f', f'bv*{cap}[ext=mp4]+ba[ext=m4a]/b{cap}[ext=mp4]/bv*{cap}+ba/b{cap}/b', '--merge-output-format', 'mp4', '--remux-video', 'mov']
    elif o['format'] == 'gif':
        a += ['-f', f'bv*{cap}[ext=mp4]/bv*{cap}/b{cap}/b', '--recode-video', 'gif']
    else:
        a += ['-f', f'bv*{cap}[ext=mp4]+ba[ext=m4a]/b{cap}[ext=mp4]/bv*{cap}+ba/b{cap}/b', '--merge-output-format', 'mp4']
    a.append('--yes-playlist' if o['playlist'] else '--no-playlist')
    if o['playlist'] and o['items']: a += ['--playlist-items', o['items'].replace(' ', '')]
    video = o['format'] in VIDEO
    if o['subtitles'] and video:
        a += ['--write-subs', '--write-auto-subs', '--sub-langs', o['subLangs']]
        a += ['--convert-subs', 'srt'] if o['subsFile'] else ['--embed-subs']
    if o['thumbnail'] and o['format'] != 'thumb': a.append('--embed-thumbnail')
    if o['metadata']: a.append('--embed-metadata')
    if o['chapters'] and video: a.append('--embed-chapters')
    if o['recode'] and video: a += ['--recode-video', 'mp4']
    if o['browser']: a += ['--cookies-from-browser', o['browser']]
    if o['start'] or o['end']: a += ['--download-sections', f"*{o['start'] or '0'}-{o['end'] or 'inf'}"]
    if o['rate']: a += ['--limit-rate', o['rate']]
    if o['fast']: a += ['-N', '4']
    if o['live']: a.append('--live-from-start')
    return a

def out_template(o):
    base = o['name'] or '%(title)s'
    return (('%(uploader)s/' if o['folders'] else '') + base + ' [%(id)s].%(ext)s')


# ---- finding programs ------------------------------------------------------------------------------------------------
def find_ytdlp():
    exe = 'yt-dlp.exe' if IS_WIN else 'yt-dlp'
    own = os.path.join(BIN, exe)
    if os.path.isfile(own): return own
    return shutil.which('yt-dlp')

def find_ffmpeg():
    own = os.path.join(BIN, 'ffmpeg.exe' if IS_WIN else 'ffmpeg')
    if os.path.isfile(own): return own
    return shutil.which('ffmpeg')

def version_of(path, flag='--version'):
    try: return subprocess.run([path, flag], capture_output=True, text=True, timeout=20).stdout.strip().splitlines()[0]
    except Exception: return None

def install_ytdlp():
    sysname, mach = platform.system(), platform.machine().lower()
    asset = 'yt-dlp.exe' if IS_WIN else 'yt-dlp_macos' if sysname == 'Darwin' else ('yt-dlp_linux_aarch64' if 'aarch64' in mach or 'arm64' in mach else 'yt-dlp_linux')
    base = 'https://github.com/yt-dlp/yt-dlp/releases/latest/download/'
    os.makedirs(BIN, exist_ok=True)
    print(f'Downloading {asset} from github.com/yt-dlp ...')
    data = urllib.request.urlopen(base + asset, timeout=120).read()
    sums = urllib.request.urlopen(base + 'SHA2-256SUMS', timeout=60).read().decode()
    want = next((l.split()[0] for l in sums.splitlines() if l.strip().endswith(' ' + asset) or l.strip().endswith('*' + asset)), None)
    got = hashlib.sha256(data).hexdigest()
    if not want or want != got: raise SystemExit('The download did not match its published checksum, so it was not installed.')
    dest = os.path.join(BIN, 'yt-dlp.exe' if IS_WIN else 'yt-dlp')
    with open(dest, 'wb') as f: f.write(data)
    if not IS_WIN: os.chmod(dest, 0o755)
    print('Installed yt-dlp', version_of(dest), 'to', dest)

def _fetch(url, timeout=300):
    req = urllib.request.Request(url, headers={'User-Agent': 'convertflow-helper/' + VERSION})
    with urllib.request.urlopen(req, timeout=timeout) as r: return r.geturl(), r.read()

def install_ffmpeg():
    """ffmpeg (and ffprobe) into ~/.convertflow/bin, checked against the publisher's SHA-256 before it is used."""
    import io, tarfile, zipfile
    sysname, mach = platform.system(), platform.machine().lower()
    arm = 'arm64' in mach or 'aarch64' in mach
    os.makedirs(BIN, exist_ok=True)
    if sysname == 'Darwin':
        # Martin Riedl's static macOS builds; each zip has a .sha256 beside it
        for tool in ('ffmpeg', 'ffprobe'):
            final, data = _fetch(f"https://ffmpeg.martin-riedl.de/redirect/latest/macos/{'arm64' if arm else 'amd64'}/release/{tool}.zip")
            want = _fetch(final + '.sha256', 60)[1].decode().split()[0]
            if hashlib.sha256(data).hexdigest() != want: raise SystemExit(f'The {tool} download did not match its published checksum, so it was not installed.')
            with zipfile.ZipFile(io.BytesIO(data)) as z:
                name = next(n for n in z.namelist() if n.rstrip('/').split('/')[-1] == tool)
                dest = os.path.join(BIN, tool)
                with open(dest, 'wb') as f: f.write(z.read(name))
                os.chmod(dest, 0o755)
    else:
        # the yt-dlp project's FFmpeg builds for Windows and Linux, with a checksums.sha256 list
        asset = 'ffmpeg-master-latest-win64-gpl.zip' if IS_WIN else f"ffmpeg-master-latest-linux{'arm64' if arm else '64'}-gpl.tar.xz"
        base = 'https://github.com/yt-dlp/FFmpeg-Builds/releases/latest/download/'
        print(f'Downloading {asset} from github.com/yt-dlp/FFmpeg-Builds (about 100 MB) ...')
        data = _fetch(base + asset, 900)[1]
        sums = _fetch(base + 'checksums.sha256', 60)[1].decode()
        want = next((l.split()[0] for l in sums.splitlines() if l.strip().endswith(asset)), None)
        if not want or hashlib.sha256(data).hexdigest() != want: raise SystemExit('The ffmpeg download did not match its published checksum, so it was not installed.')
        wanted = {'ffmpeg.exe', 'ffprobe.exe'} if IS_WIN else {'ffmpeg', 'ffprobe'}
        if IS_WIN:
            with zipfile.ZipFile(io.BytesIO(data)) as z:
                for n in z.namelist():
                    if n.split('/')[-1] in wanted and '/bin/' in n:
                        with open(os.path.join(BIN, n.split('/')[-1]), 'wb') as f: f.write(z.read(n))
        else:
            with tarfile.open(fileobj=io.BytesIO(data), mode='r:xz') as t:
                for m in t.getmembers():
                    if m.isfile() and m.name.split('/')[-1] in wanted and '/bin/' in m.name:
                        dest = os.path.join(BIN, m.name.split('/')[-1])
                        with open(dest, 'wb') as f: f.write(t.extractfile(m).read())
                        os.chmod(dest, 0o755)
    print('Installed ffmpeg', (version_of(find_ffmpeg(), '-version') or '').split(' Copyright')[0], 'to', BIN)


# ---- installing: one command sets everything up and starts the helper at login --------------------------------------
HELPER = os.path.join(CONFIG, 'convertflow-helper.py')
MAC_PLIST = os.path.join(HOME, 'Library', 'LaunchAgents', 'live.convertflow.helper.plist')
LINUX_UNIT = os.path.join(HOME, '.config', 'systemd', 'user', 'convertflow-helper.service')
WIN_STARTUP = os.path.join(os.environ.get('APPDATA', HOME), 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Startup', 'convertflow-helper.vbs')

def _python_for_background():
    exe = sys.executable
    if IS_WIN:
        w = os.path.join(os.path.dirname(exe), 'pythonw.exe')
        if os.path.isfile(w): return w
    return exe

def _running(port):
    try: return b'convertflow-helper' in urllib.request.urlopen(f'http://127.0.0.1:{port}/ping', timeout=2).read()
    except Exception: return False

def install(port, out_dir):
    os.makedirs(CONFIG, exist_ok=True)
    me = os.path.abspath(__file__)
    if me != os.path.abspath(HELPER): shutil.copyfile(me, HELPER)
    print('convertFlow helper %s: setting up in %s' % (VERSION, CONFIG))
    if not find_ytdlp(): install_ytdlp()
    else: print('yt-dlp already installed:', version_of(find_ytdlp()))
    if not find_ffmpeg():
        try: install_ffmpeg()
        except SystemExit: raise
        except Exception as e: print('Could not install ffmpeg (%s). Install it yourself later; downloads still work, converting needs it.' % e)
    else: print('ffmpeg already installed:', find_ffmpeg())
    py, args = _python_for_background(), [HELPER, '--background', '--pair', '--port', str(port), '--dir', out_dir]
    sysname = platform.system()
    if sysname == 'Darwin':
        os.makedirs(os.path.dirname(MAC_PLIST), exist_ok=True)
        items = ''.join(f'<string>{x}</string>' for x in [py] + args)
        log = os.path.join(CONFIG, 'helper.log')
        with open(MAC_PLIST, 'w') as f:
            f.write(f'<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n<plist version="1.0"><dict><key>Label</key><string>live.convertflow.helper</string><key>ProgramArguments</key><array>{items}</array><key>RunAtLoad</key><true/><key>KeepAlive</key><true/><key>StandardOutPath</key><string>{log}</string><key>StandardErrorPath</key><string>{log}</string></dict></plist>\n')
        uid = str(os.getuid())
        subprocess.run(['launchctl', 'bootout', f'gui/{uid}', MAC_PLIST], capture_output=True)
        subprocess.run(['launchctl', 'bootstrap', f'gui/{uid}', MAC_PLIST], capture_output=True)
    elif IS_WIN:
        cmd = ' '.join(f'""{x}""' for x in [py] + args)
        os.makedirs(os.path.dirname(WIN_STARTUP), exist_ok=True)
        with open(WIN_STARTUP, 'w') as f: f.write(f'CreateObject("WScript.Shell").Run "{cmd}", 0, False\n')
        subprocess.Popen([py] + args, creationflags=0x00000008 | 0x00000200, close_fds=True)
    else:
        os.makedirs(os.path.dirname(LINUX_UNIT), exist_ok=True)
        with open(LINUX_UNIT, 'w') as f:
            f.write('[Unit]\nDescription=convertFlow helper\n\n[Service]\nExecStart=%s\nRestart=on-failure\n\n[Install]\nWantedBy=default.target\n' % ' '.join([py] + args))
        if subprocess.run(['systemctl', '--user', 'enable', '--now', 'convertflow-helper.service'], capture_output=True).returncode != 0:
            subprocess.Popen([py] + args, start_new_session=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    for _ in range(20):
        if _running(port): break
        time.sleep(0.5)
    print('\nDone. The helper now starts when you log in. Opening the Downloader: press Connect there, then Allow.')
    try:
        import webbrowser; webbrowser.open(SITE + '/app/?tab=video')
    except Exception: pass
    print('If it does not connect, open %s/app/?tab=video in Chrome, Edge or Firefox.' % SITE)

def uninstall():
    sysname = platform.system()
    if sysname == 'Darwin':
        subprocess.run(['launchctl', 'bootout', f'gui/{os.getuid()}', MAC_PLIST], capture_output=True)
        try: os.remove(MAC_PLIST)
        except OSError: pass
    elif IS_WIN:
        try: os.remove(WIN_STARTUP)
        except OSError: pass
    else:
        subprocess.run(['systemctl', '--user', 'disable', '--now', 'convertflow-helper.service'], capture_output=True)
        try: os.remove(LINUX_UNIT)
        except OSError: pass
    shutil.rmtree(BIN, ignore_errors=True)
    for name in ('pairing-code', 'paired', 'helper.log'):
        try: os.remove(os.path.join(CONFIG, name))
        except OSError: pass
    print('Removed the helper\'s login item, yt-dlp, ffmpeg and pairing code. Downloaded files were kept.')


# ---- asking the person at this computer -------------------------------------------------------------------------------
ASK_LOCK = threading.Lock()

def ask_allow(origin):
    """Shows a dialog on this computer. True = Allow, False = Deny or no answer in a minute, None = no dialog possible."""
    site = re.sub(r'^https?://', '', origin)
    msg = f'{site} wants to use the convertFlow helper to download videos and audio on this computer.\n\nAllow it?'
    try:
        if platform.system() == 'Darwin':
            script = ('display dialog "%s" with title "convertFlow helper" buttons {"Deny", "Allow"} default button "Allow" '
                      'cancel button "Deny" with icon caution giving up after 60' % msg.replace('"', ''))
            r = subprocess.run(['osascript', '-e', script], capture_output=True, text=True, timeout=75)
            return 'button returned:Allow' in r.stdout and 'gave up:true' not in r.stdout
        if IS_WIN:
            import ctypes
            # MB_YESNO | MB_ICONQUESTION | MB_TOPMOST | MB_SETFOREGROUND; IDYES = 6
            return ctypes.windll.user32.MessageBoxW(None, msg.replace('\n\nAllow it?', '\n\nAllow it? (Yes = Allow)'), 'convertFlow helper', 0x4 | 0x20 | 0x40000 | 0x10000) == 6
        for cmd in (['zenity', '--question', '--title=convertFlow helper', '--ok-label=Allow', '--cancel-label=Deny', '--timeout=60', '--text=' + msg],
                    ['kdialog', '--title', 'convertFlow helper', '--yes-label', 'Allow', '--no-label', 'Deny', '--yesno', msg]):
            if shutil.which(cmd[0]): return subprocess.run(cmd, timeout=75).returncode == 0
    except Exception:
        return None
    return None


# ---- jobs ------------------------------------------------------------------------------------------------------------
JOBS = {}
LOCK = threading.Lock()

class Job:
    def __init__(self, opts, out_dir):
        self.id = uuid.uuid4().hex[:10]; self.opts = opts; self.dir = out_dir; self.status = 'starting'; self.percent = 0.0
        self.speed = None; self.eta = None; self.files = []; self.log = []; self.proc = None; self.item = ''; self.error = ''; self.started = time.time()

    def public(self):
        return {'id': self.id, 'status': self.status, 'percent': round(self.percent, 1), 'speed': self.speed, 'eta': self.eta, 'files': self.files,
                'item': self.item, 'error': self.error, 'log': self.log[-6:], 'url': self.opts['url']}

    def run(self):
        exe = find_ytdlp()
        if not exe: self.status, self.error = 'error', 'yt-dlp is not installed. Run:  python3 convertflow-helper.py --install-ytdlp'; return
        args = [exe, '--no-colors', '--newline', '--progress', '--no-warnings', '-P', self.dir, '-o', out_template(self.opts),
                '--progress-template', 'download:CFP %(progress.downloaded_bytes)s %(progress.total_bytes)s %(progress.total_bytes_estimate)s %(progress.speed)s %(progress.eta)s',
                '--print', 'after_move:CFFILE:%(filepath)s', '--no-simulate', '--windows-filenames' if IS_WIN else '--no-windows-filenames']
        if self.opts['archive']: args += ['--download-archive', os.path.join(self.dir, 'downloaded.txt')]
        ff = find_ffmpeg()
        if ff: args += ['--ffmpeg-location', os.path.dirname(ff)]
        args += build_args(self.opts) + ['--', self.opts['url']]
        try:
            self.proc = subprocess.Popen(args, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, bufsize=1, encoding='utf-8', errors='replace')
        except OSError as e:
            self.status, self.error = 'error', str(e); return
        self.status = 'downloading'
        for line in self.proc.stdout:
            line = line.rstrip()
            if line.startswith('CFP '):
                p = line.split()[1:]
                def num(i):
                    try: return float(p[i])
                    except Exception: return None
                done, total, est = num(0), num(1), num(2)
                t = total or est
                if done is not None and t: self.percent = min(99.9, done / t * 100)
                self.speed, self.eta = num(3), num(4)
            elif line.startswith('CFFILE:'):
                self.files.append(line[7:]); self.percent = 100.0
            elif line.startswith('[download] Downloading item'):
                self.item = line.replace('[download] Downloading ', '')
            elif line.startswith('[Merger]') or line.startswith('[ExtractAudio]') or line.startswith('[VideoConvertor]') or line.startswith('[EmbedSubtitle]'):
                self.status = 'processing'; self.log.append(line[:160])
            elif line.startswith('ERROR') or line.startswith('WARNING'):
                self.log.append(line[:200])
        code = self.proc.wait()
        if self.status == 'cancelled': return
        if code == 0: self.status, self.percent = 'done', 100.0
        else:
            self.status = 'error'
            self.error = next((l for l in reversed(self.log) if l.startswith('ERROR')), 'yt-dlp stopped with an error (code %d).' % code).replace('ERROR: ', '')


# ---- web server ------------------------------------------------------------------------------------------------------
class Handler(BaseHTTPRequestHandler):
    server_version = 'convertflow-helper/' + VERSION
    def log_message(self, *a): pass

    def _origin_ok(self):
        o = self.headers.get('Origin')
        return o is None or o in self.server.origins

    def _host_ok(self):
        return (self.headers.get('Host') or '').split(':')[0] in ('127.0.0.1', 'localhost')

    def _cors(self):
        o = self.headers.get('Origin')
        if o and o in self.server.origins:
            self.send_header('Access-Control-Allow-Origin', o); self.send_header('Vary', 'Origin')
            self.send_header('Access-Control-Allow-Headers', 'Content-Type, X-CF-Token')
            self.send_header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
            self.send_header('Access-Control-Allow-Private-Network', 'true')

    def _send(self, code, body, ctype='application/json'):
        raw = body if isinstance(body, bytes) else (json.dumps(body) if ctype == 'application/json' else str(body)).encode()
        self.send_response(code); self._cors(); self.send_header('Content-Type', ctype + '; charset=utf-8'); self.send_header('Content-Length', str(len(raw))); self.send_header('Cache-Control', 'no-store'); self.end_headers(); self.wfile.write(raw)

    def _authed(self):
        return secrets.compare_digest(self.headers.get('X-CF-Token', ''), self.server.token)

    def do_OPTIONS(self):
        if not (self._host_ok() and self._origin_ok()): return self._send(403, {'error': 'forbidden'})
        self.send_response(204); self._cors(); self.send_header('Content-Length', '0'); self.end_headers()

    def _body(self):
        n = int(self.headers.get('Content-Length') or 0)
        if n < 0 or n > 20000: raise ValueError('Too large.')
        return json.loads(self.rfile.read(n) or b'{}')

    def do_GET(self): self._route('GET')
    def do_POST(self): self._route('POST')

    def _route(self, method):
        if not (self._host_ok() and self._origin_ok()): return self._send(403, {'error': 'This page is not allowed to use the helper.'})
        path = self.path.split('?')[0]
        try:
            if path == '/' and method == 'GET':
                return self._send(200, 'convertFlow helper is running. Use the Video tab in convertFlow.\n', 'text/plain')
            if path == '/ping':
                y, f = find_ytdlp(), find_ffmpeg()
                base = {'ok': True, 'name': 'convertflow-helper', 'version': VERSION, 'needsToken': True, 'canPair': time.time() < self.server.pair_until}
                if self._authed(): base.update({'paired': True, 'ytdlp': version_of(y) if y else None, 'ffmpeg': bool(f), 'dir': self.server.out_dir, 'os': platform.system()})
                return self._send(200, base)
            if path == '/pair' and method == 'POST':
                # only a browser page on an allowed site gets here (Host and Origin are checked above); the person at
                # this computer approves it in a dialog. Without any dialog, the short window after setup is used.
                origin = self.headers.get('Origin')
                if not origin: return self._send(403, {'error': 'Pairing must come from the convertFlow page.'})
                if not ASK_LOCK.acquire(blocking=False): return self._send(409, {'error': 'A connection request is already waiting for an answer on this computer.'})
                try:
                    if time.time() < self.server.deny_until: return self._send(429, {'error': 'The last request was denied. Wait a moment before trying again.'})
                    ok = ask_allow(origin)
                    if ok is None: ok = time.time() < self.server.pair_until
                    if not ok:
                        self.server.deny_until = time.time() + 15
                        return self._send(403, {'error': 'Not allowed. Click Allow in the helper’s window on this computer, or enter the pairing code.'})
                    self.server.pair_until = 0
                    try: open(os.path.join(CONFIG, 'paired'), 'w').close()
                    except OSError: pass
                    return self._send(200, {'code': self.server.token})
                finally: ASK_LOCK.release()
            if not self._authed(): return self._send(401, {'error': 'Pairing code needed.'})
            if path == '/info' and method == 'POST':
                url = clean_opts({**self._body(), 'format': 'mp4'})['url']
                y = find_ytdlp()
                if not y: return self._send(400, {'error': 'yt-dlp is not installed. Run: python3 convertflow-helper.py --install-ytdlp'})
                r = subprocess.run([y, '-J', '--no-warnings', '--no-playlist', '--', url], capture_output=True, text=True, timeout=90, encoding='utf-8', errors='replace')
                if r.returncode != 0: return self._send(400, {'error': (r.stderr.strip().splitlines() or ['yt-dlp could not read that link.'])[-1].replace('ERROR: ', '')})
                return self._send(200, r.stdout.encode(), 'application/json')
            if path == '/download' and method == 'POST':
                o = clean_opts(self._body())
                with LOCK:
                    if sum(1 for j in JOBS.values() if j.status in ('starting', 'downloading', 'processing')) >= 3: return self._send(429, {'error': 'Three downloads are already running. Wait for one to finish.'})
                    j = Job(o, self.server.out_dir); JOBS[j.id] = j
                os.makedirs(self.server.out_dir, exist_ok=True)
                threading.Thread(target=j.run, daemon=True).start()
                return self._send(200, j.public())
            m = re.fullmatch(r'/jobs/([0-9a-f]{10})(/cancel)?', path)
            if m:
                j = JOBS.get(m.group(1))
                if not j: return self._send(404, {'error': 'No such download.'})
                if m.group(2) and method == 'POST':
                    j.status = 'cancelled'
                    if j.proc and j.proc.poll() is None: j.proc.terminate()
                return self._send(200, j.public())
            if path == '/jobs' and method == 'GET': return self._send(200, [j.public() for j in list(JOBS.values())[-20:]])
            if path == '/open' and method == 'POST':
                target = self.server.out_dir; fp = (self._body().get('file') or '')
                if fp and os.path.isfile(fp) and os.path.commonpath([os.path.realpath(fp), os.path.realpath(self.server.out_dir)]) == os.path.realpath(self.server.out_dir): target = fp
                if platform.system() == 'Darwin': subprocess.Popen(['open', '-R', target] if target != self.server.out_dir else ['open', target])
                elif IS_WIN: subprocess.Popen(['explorer', '/select,' + target] if target != self.server.out_dir else ['explorer', target])
                else: subprocess.Popen(['xdg-open', os.path.dirname(target) if os.path.isfile(target) else target])
                return self._send(200, {'ok': True})
            if path == '/self-update' and method == 'POST':
                # replace this file with the newest helper from the site, then restart in place
                me = os.path.abspath(__file__)
                data = _fetch(SITE + '/helper/convertflow-helper.py', 60)[1]
                m = re.search(rb"^VERSION = '([0-9.]+)'", data, re.M)
                vt = lambda v: tuple(int(x) for x in v.split('.'))
                if not m or vt(m.group(1).decode()) <= vt(VERSION): return self._send(200, {'message': 'Already up to date.'})
                compile(data, me, 'exec')  # refuse anything that is not valid Python
                tmp = me + '.new'
                with open(tmp, 'wb') as f: f.write(data)
                os.replace(tmp, me)
                def restart():
                    time.sleep(0.5); self.server.server_close()
                    os.execv(sys.executable, [sys.executable, me] + sys.argv[1:])
                threading.Thread(target=restart, daemon=True).start()
                return self._send(200, {'message': 'Updated to %s; restarting.' % m.group(1).decode()})
            if path == '/update' and method == 'POST':
                y = find_ytdlp()
                if not y: return self._send(400, {'error': 'yt-dlp is not installed.'})
                if os.path.dirname(y) != BIN: return self._send(200, {'message': 'yt-dlp came from your system. Update it with: yt-dlp -U (or your package manager).'})
                r = subprocess.run([y, '-U'], capture_output=True, text=True, timeout=120)
                return self._send(200, {'message': (r.stdout or r.stderr).strip()[-300:]})
            return self._send(404, {'error': 'Not found.'})
        except (ValueError, json.JSONDecodeError) as e: return self._send(400, {'error': str(e)})
        except subprocess.TimeoutExpired: return self._send(504, {'error': 'That took too long. Try again.'})
        except Exception as e: return self._send(500, {'error': 'Helper error: %s' % e})


def load_token():
    os.makedirs(CONFIG, exist_ok=True)
    p = os.path.join(CONFIG, 'pairing-code')
    try:
        t = open(p).read().strip()
        if re.fullmatch(r'[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}', t): return t
    except OSError: pass
    alpha = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
    t = '-'.join(''.join(secrets.choice(alpha) for _ in range(4)) for _ in range(3))
    with open(p, 'w') as f: f.write(t)
    try: os.chmod(p, 0o600)
    except OSError: pass
    return t


def main():
    ap = argparse.ArgumentParser(description='convertFlow helper for the Video tab')
    ap.add_argument('--port', type=int, default=PORT); ap.add_argument('--dir', default=os.path.join(HOME, 'Downloads', 'convertFlow'))
    ap.add_argument('--allow-origin', action='append', default=[], help='an extra site allowed to use the helper, e.g. http://localhost:4321')
    ap.add_argument('--install-ytdlp', action='store_true', help='download yt-dlp (checked against its published checksum) into ~/.convertflow/bin')
    ap.add_argument('--install-ffmpeg', action='store_true', help='download ffmpeg (checked against its published checksum) into ~/.convertflow/bin')
    ap.add_argument('--install', action='store_true', help='set everything up: yt-dlp, ffmpeg, start at login, and connect the Downloader')
    ap.add_argument('--uninstall', action='store_true', help='remove the login item, yt-dlp, ffmpeg and the pairing code')
    ap.add_argument('--pair', action='store_true', help='let the convertFlow page pair by itself for the next ten minutes')
    ap.add_argument('--background', action='store_true', help=argparse.SUPPRESS)
    ap.add_argument('--new-code', action='store_true', help='make a new pairing code')
    a = ap.parse_args()
    if a.install_ytdlp: install_ytdlp(); return
    if a.install_ffmpeg: install_ffmpeg(); return
    if a.uninstall: uninstall(); return
    if a.install:
        if _running(a.port) and not a.background: print('A helper is already running on this computer; stop it (Ctrl+C in its window) and run this again to update it.')
        else: install(a.port, os.path.abspath(a.dir))
        return
    if a.new_code:
        try: os.remove(os.path.join(CONFIG, 'pairing-code'))
        except OSError: pass
    srv = ThreadingHTTPServer(('127.0.0.1', a.port), Handler)
    srv.token, srv.out_dir, srv.origins = load_token(), os.path.abspath(a.dir), set(DEFAULT_ORIGINS + a.allow_origin)
    # the page may fetch the code by itself until it has paired once, or for ten minutes after --pair
    never_paired = not os.path.exists(os.path.join(CONFIG, 'paired'))
    srv.pair_until = time.time() + PAIR_WINDOW if (a.pair or never_paired) else 0
    srv.deny_until = 0
    y = find_ytdlp()
    print('\nconvertFlow helper %s' % VERSION)
    print('  Pairing code : %s   (paste it into the Video tab)' % srv.token)
    print('  Saves to     : %s' % srv.out_dir)
    print('  yt-dlp       : %s' % (version_of(y) if y else 'NOT FOUND, run  python3 convertflow-helper.py --install-ytdlp'))
    print('  ffmpeg       : %s' % (find_ffmpeg() or 'NOT FOUND, run  python3 convertflow-helper.py --install-ffmpeg'))
    print('  Connect      : press Connect in the Downloader and click Allow when this computer asks')
    print('  Listening on : http://127.0.0.1:%d  (this computer only). Press Ctrl+C to stop.\n' % a.port)
    try: srv.serve_forever()
    except KeyboardInterrupt: print('Stopped.')

if __name__ == '__main__': main()
