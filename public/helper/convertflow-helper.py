#!/usr/bin/env python3
"""convertFlow helper: lets the convertFlow Video tab use yt-dlp on THIS computer.

Run it once:   python3 convertflow-helper.py
Then paste the pairing code it prints into the Video tab.

What it does
  * listens on 127.0.0.1 only (never on your network), and answers only the convertFlow page and a pairing code;
  * reads a video's real formats and downloads it with yt-dlp, with a progress bar in the page;
  * saves files to ~/Downloads/convertFlow (change it with --dir).
What it never does
  * run anything the page sends as a command: the page sends choices (format, quality, trim...) that are checked
    here and turned into a fixed yt-dlp command line;
  * accept links other than http(s); upload files; or contact anyone except the site you ask it to download from
    (and GitHub, only if you run --install-ytdlp).
Only download what you made, have permission to use, or that is licensed for download.
"""
import argparse, hashlib, json, os, platform, re, secrets, shutil, subprocess, sys, threading, time, urllib.request, uuid
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

VERSION = '1.0.0'
PORT = 47321
HOME = os.path.expanduser('~')
CONFIG = os.path.join(HOME, '.convertflow')
BIN = os.path.join(CONFIG, 'bin')
DEFAULT_ORIGINS = ['https://convertflow.live', 'https://www.convertflow.live', 'http://localhost:4321', 'http://127.0.0.1:4321']
BROWSERS = ['', 'chrome', 'firefox', 'safari', 'edge', 'brave', 'chromium', 'opera', 'vivaldi']
FORMATS = ['mp4', 'webm', 'mp3', 'm4a', 'thumb']
IS_WIN = platform.system() == 'Windows'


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
    elif o['format'] == 'm4a':
        a += ['-x', '--audio-format', 'm4a']
    elif o['format'] == 'webm':
        a += ['-f', f'bv*{cap}[ext=webm]+ba[ext=webm]/b{cap}[ext=webm]/b{cap}/b', '--merge-output-format', 'webm']
    else:
        a += ['-f', f'bv*{cap}[ext=mp4]+ba[ext=m4a]/b{cap}[ext=mp4]/bv*{cap}+ba/b{cap}/b', '--merge-output-format', 'mp4']
    a.append('--yes-playlist' if o['playlist'] else '--no-playlist')
    if o['playlist'] and o['items']: a += ['--playlist-items', o['items'].replace(' ', '')]
    video = o['format'] in ('mp4', 'webm')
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
                y, f = find_ytdlp(), shutil.which('ffmpeg')
                base = {'ok': True, 'name': 'convertflow-helper', 'version': VERSION, 'needsToken': True}
                if self._authed(): base.update({'paired': True, 'ytdlp': version_of(y) if y else None, 'ffmpeg': bool(f), 'dir': self.server.out_dir, 'os': platform.system()})
                return self._send(200, base)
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
    ap.add_argument('--new-code', action='store_true', help='make a new pairing code')
    a = ap.parse_args()
    if a.install_ytdlp: install_ytdlp(); return
    if a.new_code:
        try: os.remove(os.path.join(CONFIG, 'pairing-code'))
        except OSError: pass
    srv = ThreadingHTTPServer(('127.0.0.1', a.port), Handler)
    srv.token, srv.out_dir, srv.origins = load_token(), os.path.abspath(a.dir), set(DEFAULT_ORIGINS + a.allow_origin)
    y = find_ytdlp()
    print('\nconvertFlow helper %s' % VERSION)
    print('  Pairing code : %s   (paste it into the Video tab)' % srv.token)
    print('  Saves to     : %s' % srv.out_dir)
    print('  yt-dlp       : %s' % (version_of(y) if y else 'NOT FOUND, run  python3 convertflow-helper.py --install-ytdlp'))
    print('  ffmpeg       : %s' % ('found' if shutil.which('ffmpeg') else 'NOT FOUND (needed to merge video+audio and make MP3)'))
    print('  Listening on : http://127.0.0.1:%d  (this computer only). Press Ctrl+C to stop.\n' % a.port)
    try: srv.serve_forever()
    except KeyboardInterrupt: print('Stopped.')

if __name__ == '__main__': main()
