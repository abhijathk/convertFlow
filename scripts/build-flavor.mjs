// Builds a single-section app bundle: node scripts/build-flavor.mjs units
// Output: dist-flavor/<category>/ — ready to be used as Tauri's frontendDist.
// Every Flow app follows docs/flow-app-standards.md; check one with `npm run test:flavors -- <category>`.
import { spawnSync } from 'node:child_process';
import { cpSync, rmSync, readdirSync, statSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const cat = process.argv[2];
if (!cat) { console.error('usage: build-flavor.mjs <category>'); process.exit(1); }
const out = join('dist-flavor', cat), raw = out + '.raw'; // raw keeps the full build so the prune can be re-run cheaply
const tauriConf = (f) => (existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : {});
const version = tauriConf(`src-tauri/tauri.${cat}.conf.json`).version ?? tauriConf('src-tauri/tauri.conf.json').version ?? '1.0.0';
const pruneOnly = !!process.env.PRUNE_ONLY; // re-run just the pruning on an existing build
if (!pruneOnly) rmSync(raw, { recursive: true, force: true });

const r = pruneOnly ? { status: 0 } : spawnSync('npx', ['astro', 'build'], { stdio: 'inherit', env: { ...process.env, PUBLIC_APP_VERSION: version, PUBLIC_APP_CATEGORY: cat, APP_OUT_DIR: raw } });
if (r.status !== 0) process.exit(r.status ?? 1);

// The flavor page becomes the app's index; everything the section never uses is dropped.
rmSync(out, { recursive: true, force: true });
cpSync(raw, out, { recursive: true });
cpSync(join(out, 'flavor', 'index.html'), join(out, 'index.html'));
for (const d of ['flavor', 'app', 'about', 'help', 'privacy', 'releases', 'support', 'writer', 'compare', 'design', 'word-editor', 'image-editor', 'notepad', 'sw.js', 'data'])
  rmSync(join(out, d), { recursive: true, force: true });

// Keep only the chunks reachable from the entry page. Tool groups (defs/<group>) the section never uses are not followed.
const meta = readFileSync('src/lib/toolkit/meta.generated.ts', 'utf8');
const groupsOf = (c) => new Set([...meta.matchAll(new RegExp(`"category":"${c}"[^}]*?"group":"([^"]+)"`, 'g'))].map(m => m[1]));
const need = groupsOf(cat);
// The app shell itself imports some tool groups directly (UNIT_PARTS from defs/units); those load at startup for
// every section app, so they are never pruned (removing one leaves the shell unable to start).
for (const m of readFileSync('src/components/flavor/MobileShell.svelte', 'utf8').matchAll(/from '\.\.\/\.\.\/lib\/toolkit\/defs\/(\w+)'/g)) need.add(m[1]);
const allGroups = [...readFileSync('src/lib/toolkit/loader.ts', 'utf8').matchAll(/^\s{2}(\w+): \(\) => import/gm)].map(m => m[1]);
const skip = new RegExp(`^(${allGroups.filter(g => !need.has(g)).join('|')})\\.[\\w-]{8}\\.js$`);
// Interactive views (ToolView imports them lazily) are only kept for tools the section's groups actually use.
const GROUP_FILES = { dev: 'dev dev2 dev3', units: 'units', utilities: 'utilities' };
const defsDir = 'src/lib/toolkit/defs';
const defSrc = readdirSync(defsDir).filter(f => f.endsWith('.ts')).map(f => readFileSync(join(defsDir, f), 'utf8')).join('\n');
const customOf = (c) => new Set([...defSrc.matchAll(new RegExp(`category: '${c}'[^\\n]*?custom: '(\\w+)'|custom: '(\\w+)'[^\\n]*?category: '${c}'`, 'g'))].map(m => m[1] || m[2]));
const viewFile = Object.fromEntries([...readFileSync('src/components/toolkit/customViews.ts', 'utf8').matchAll(/(\w+): \(\) => import\('\.\/custom\/(\w+)\.svelte'\)/g)].map(m => [m[1], m[2]]));
const wantViews = new Set([...customOf(cat)].map(k => viewFile[k]).filter(Boolean));
const panelFor = { PdfPanel: ['pdf'], BusLab: ['hardware'], CaptionPanel: ['media'], TablePanel: ['data', 'dataprep'], DocumentView: ['business'],
  PeriodicTableView: ['chemistry'], FormulaDirectory: ['chemistry'], MoleculeStudioView: ['chemistry'], MechanismView: ['chemistry'], PlotStudioView: ['chemistry'], LabTimerView: ['chemistry'], LabNotebookView: ['chemistry'] };
const dropChunk = (f) => { const m = f.match(/^(\w+(?:View|Panel)|BusLab|FormulaDirectory)\.[\w-]{8}\.(?:js|css)$/); if (!m || m[1] === 'ToolView') return false; return panelFor[m[1]] ? !panelFor[m[1]].includes(cat) : !wantViews.has(m[1]); };
const astro = join(out, '_astro');
const files = new Set(readdirSync(astro));
const keep = new Set(), todo = [readFileSync(join(out, 'index.html'), 'utf8')];
// Vite's preload map lists every chunk in the site; only real import()/import-from references count.
const visit = (text) => { text = text.replace(/__vite__mapDeps=[\s\S]*?\.f\|\|\(\w+\.f=\[[^\]]*\]\)/, ''); for (const m of text.matchAll(/[\w.-]+\.(?:m?js|css|wasm|json|bin|onnx|ttf|woff2?|svg|png|txt)/g)) { const f = m[0]; if (files.has(f) && !keep.has(f) && !skip.test(f) && !dropChunk(f)) { keep.add(f); if (/\.(m?js|css)$/.test(f)) todo.push(readFileSync(join(astro, f), 'utf8')); } } };
while (todo.length) visit(todo.pop());
// Stylesheets are tiny and Vite preloads them by name with the tool code; a missing one fails the whole import.
for (const f of files) if (!keep.has(f) && !f.endsWith('.css')) rmSync(join(astro, f), { force: true });
console.log(`kept ${keep.size} of ${files.size} chunks (groups: ${[...need].join(', ')})`);

const size = (p) => statSync(p).isDirectory() ? readdirSync(p).reduce((n, f) => n + size(join(p, f)), 0) : statSync(p).size;
console.log(`\n${cat}: ${(size(out) / 1048576).toFixed(1)} MB in ${out}`);
console.log("Check it against docs/flow-app-standards.md: npm run test:flavors -- " + cat);
