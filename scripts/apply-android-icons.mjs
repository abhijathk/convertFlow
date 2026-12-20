// Writes a section app's launcher icon into the generated Android project (src-tauri/gen is not committed).
// usage: node scripts/apply-android-icons.mjs units   — needs macOS `sips`.
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const flavor = process.argv[2];
if (!flavor) { console.error('usage: apply-android-icons.mjs <flavor>'); process.exit(1); }
const src = join('src-tauri', 'flavors', flavor), res = join('src-tauri', 'gen', 'android', 'app', 'src', 'main', 'res');
const resize = (from, to, px) => execFileSync('sips', ['-z', String(px), String(px), join(src, from), '--out', to], { stdio: 'ignore' });

// Adaptive icon (Android 8+): 108 dp layers, 432 px at the largest density.
const nodpi = join(res, 'drawable-nodpi'); mkdirSync(nodpi, { recursive: true });
resize('foreground.png', join(nodpi, 'ic_launcher_foreground.png'), 432);
resize('background.png', join(nodpi, 'ic_launcher_background.png'), 432);
resize('monochrome.png', join(nodpi, 'ic_launcher_monochrome.png'), 432);
const any = join(res, 'mipmap-anydpi-v26'); mkdirSync(any, { recursive: true });
const xml = `<?xml version="1.0" encoding="utf-8"?>\n<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n  <background android:drawable="@drawable/ic_launcher_background"/>\n  <foreground android:drawable="@drawable/ic_launcher_foreground"/>\n  <monochrome android:drawable="@drawable/ic_launcher_monochrome"/>\n</adaptive-icon>\n`;
writeFileSync(join(any, 'ic_launcher.xml'), xml); writeFileSync(join(any, 'ic_launcher_round.xml'), xml);

// Older phones (minSdk 24) use the flat icon.
for (const [d, px] of [['mdpi', 48], ['hdpi', 72], ['xhdpi', 96], ['xxhdpi', 144], ['xxxhdpi', 192]]) {
  const dir = join(res, `mipmap-${d}`); mkdirSync(dir, { recursive: true });
  for (const f of readdirSync(dir)) if (/^ic_launcher.*\.(png|webp)$/.test(f)) rmSync(join(dir, f));
  resize('master.png', join(dir, 'ic_launcher.png'), px); resize('master.png', join(dir, 'ic_launcher_round.png'), px);
}
console.log(`Android icons applied for ${flavor}`);
