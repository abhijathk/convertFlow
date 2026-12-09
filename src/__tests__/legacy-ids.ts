// Many single-purpose tools were merged into mode-based tools. This maps the old tool ids
// (and their option names) onto the merged tools so the original behaviour stays covered.
import { getTool, defaultOpts } from '../lib/toolkit/registry';
import type { ToolDef, ToolOpts } from '../lib/toolkit/types';

type O = Record<string, string | number | boolean>;
interface Legacy { to: string; mode?: string; set?: O; fn?: (o: O) => O }
const L: Record<string, Legacy> = {};
const m = (to: string, pairs: Record<string, string>, set?: O) => { for (const [old, mode] of Object.entries(pairs)) L[old] = { to, mode, set }; };
const caseOf = (old: string, key: string) => (L[old] = { to: 'case-converter', set: { mode: key } });
Object.entries({ lowercase: 'lower', uppercase: 'upper', 'title-case': 'title', 'sentence-case': 'sentence', 'camel-case': 'camel', 'pascal-case': 'pascal', 'snake-case': 'snake', 'kebab-case': 'kebab', 'constant-case': 'constant', 'dot-case': 'dot', 'path-case': 'path' }).forEach(([a, b]) => caseOf(a, b));
m('line-tools', { 'remove-duplicate-lines': 'dedupe', 'sort-lines': 'sort', 'reverse-lines': 'reverse', 'shuffle-lines': 'shuffle', 'line-numbers': 'number' });
m('text-extractor', { 'extract-urls': 'urls', 'extract-emails': 'emails', 'extract-hashtags': 'hashtags', 'extract-mentions': 'mentions', 'extract-numbers': 'numbers', 'extract-phone-numbers': 'phones' });
m('markdown-tools', { 'markdown-toc': 'toc', 'markdown-link-extractor': 'links', 'markdown-formatter': 'format' });
m('text-encryption', { 'encrypt-text': 'encrypt', 'decrypt-text': 'decrypt' });
m('csv-json-converter', { 'csv-to-json': 'csv2json', 'json-to-csv': 'json2csv' });
m('csv-analyzer', { 'csv-validator': 'validate' }); m('csv-cleaner', { 'csv-duplicates': 'duplicates', 'csv-missing': 'missing', 'csv-formatter': 'format' });
m('statistics-calculator', { 'standard-deviation': 'stddev', 'percentile-calculator': 'percentile' }); L['statistics-calculator'] = { to: 'statistics-calculator', mode: 'summary' };
m('json-formatter', { 'json-minifier': 'minify', 'json-sort-keys': 'sort', 'json-viewer': 'tree' }); L['json-formatter'] = { to: 'json-formatter', mode: 'format' };
m('json-flatten', { 'json-flatten': 'flatten', 'json-unflatten': 'unflatten' }); m('json-escape', { 'json-escape': 'escape', 'json-unescape': 'unescape' }); m('yaml-tools', { 'yaml-json': 'convert', 'yaml-formatter': 'format' });
L['json-to-sql'] = { to: 'sql-insert-generator' }; L['csv-to-sql'] = { to: 'sql-insert-generator' };
for (const [old, mode] of Object.entries({ base64: 'base64', 'base32-encoder': 'base32', 'unicode-converter': 'unicode', 'code-point-converter': 'codepoint', 'binary-converter': 'binary', 'octal-converter': 'octal', 'ascii-converter': 'ascii', 'morse-code': 'morse', rot13: 'rot' })) L[old] = { to: 'text-encoder', mode };
L['hex-encoder'] = { to: 'text-encoder', mode: 'hex', set: { 'hex.dir': 'enc' } }; L['hex-decoder'] = { to: 'text-encoder', mode: 'hex', set: { 'hex.dir': 'dec' } };
m('url-tools', { 'url-cleaner': 'clean', 'url-parser': 'parse', 'query-string-builder': 'query', 'utm-builder': 'utm' }); m('http-request-code', { 'curl-converter': 'curl' }); m('ip-tools', { 'subnet-calculator': 'subnet', 'cidr-splitter': 'split', 'ip-range-to-cidr': 'range', 'ip-converter': 'convert', 'ipv6-calculator': 'ipv6' });
m('semver-tool', { 'semver-calculator': 'calc', 'semver-parser': 'parse' }); m('id-generator', { 'uuid-generator': 'uuid', 'nanoid-generator': 'nanoid' }); m('jwt-tool', { 'jwt-decoder': 'decode', 'jwt-generator': 'generate' });
m('code-formatter', { 'html-formatter': 'html', 'html-minifier': 'html-min', 'css-formatter': 'css', 'css-minifier': 'css-min', 'xml-formatter': 'xml', 'xml-validator': 'xml-val', 'sql-formatter': 'sql', 'sql-minifier': 'sql-min' });
L['regex-match-extractor'] = { to: 'regex-tester', set: { mode: 'extract' } };
const slug = (k: string) => k.toLowerCase().replace(/[^a-z]+/g, '');
L['length-converter'] = { to: 'unit-converter', fn: o => ({ kind: 'Length', v: o.v, from_length: o.from, to_length: o.to }) };
L['temperature-converter'] = { to: 'unit-converter', fn: o => ({ kind: 'Temperature', v: o.v, from_temperature: o.from }) };
L['unit-converter'] = { to: 'unit-converter', fn: o => ({ kind: o.kind, v: o.v, ['from_' + slug(String(o.kind))]: o.from, ['to_' + slug(String(o.kind))]: o.to }) };
m('percentage-calculator', { 'percentage-calculator': 'calc', 'percentage-change': 'change' }); m('ratio-calculator', { 'aspect-ratio': 'aspect', 'proportion-calculator': 'proportion', 'resolution-calculator': 'resolution' }); L['ratio-calculator'] = { to: 'ratio-calculator', mode: 'ratio' };
m('math-tools', { 'prime-checker': 'prime', 'gcd-lcm': 'gcd', 'factorial-calculator': 'factorial', 'exponent-calculator': 'power', 'logarithm-calculator': 'log', 'modulo-calculator': 'mod', 'quadratic-solver': 'quadratic', 'fraction-calculator': 'fraction', 'weighted-average': 'wavg' });
L['scientific-calculator-pro'] = { to: 'scientific-calculator' };
m('loan-calculator', { 'emi-calculator': 'emi', 'mortgage-calculator': 'mortgage' }); L['loan-calculator'] = { to: 'loan-calculator', mode: 'loan' };
m('investment-calculators', { 'compound-interest': 'compound', 'simple-interest': 'simple', 'sip-calculator': 'sip', 'cagr-calculator': 'cagr', 'inflation-calculator': 'inflation', 'savings-goal': 'goal', 'roi-calculator': 'roi', 'rule-of-72': 'rule72' });
m('shopping-calculators', { 'tip-calculator': 'tip', 'discount-calculator': 'discount', 'vat-calculator': 'vat', 'unit-price': 'unit' }); m('running-cost-calculators', { 'fuel-cost-calculator': 'fuel', 'electricity-cost-calculator': 'electricity' }); m('health-calculators', { 'bmi-calculator': 'bmi', 'calorie-calculator': 'calorie', 'pace-calculator': 'pace' });
m('number-words', { 'number-to-words': 'words', 'amount-in-words': 'amount', 'roman-numerals': 'roman' });
m('date-calculators', { 'age-calculator': 'age', 'date-difference': 'diff', 'working-days': 'working', 'add-days': 'add', 'week-number': 'week', 'time-calculator': 'time', 'duration-calculator': 'duration' });
m('time-zones', { 'timezone-converter': 'convert', 'world-clock': 'world' }); m('random-generators', { 'random-number': 'number', 'random-picker': 'pick', 'dice-roller': 'dice', 'random-color': 'color', 'random-name': 'name' });
m('business-calculators', { 'profit-margin': 'margin', 'markup-calculator': 'markup', 'break-even-calculator': 'breakeven', 'revenue-calculator': 'revenue', 'commission-calculator': 'commission' });
m('ad-metrics', { 'roas-calculator': 'roas', 'ctr-calculator': 'ctr', 'cpc-calculator': 'cpc', 'cpm-calculator': 'cpm', 'conversion-rate': 'conversion' }); m('work-pay-calculators', { 'salary-calculator': 'salary', 'freelance-rate-calculator': 'freelance', 'invoice-hours': 'hours' });
m('gradient-generator', { 'gradient-generator': 'classic', 'mesh-gradient-generator': 'mesh' }); m('pattern-generator', { 'pattern-generator': 'svg', 'css-pattern-generator': 'css', 'background-generator': 'bg' }); m('noise-generator', { 'css-noise-generator': 'css', 'noise-texture-generator': 'svg' });
m('ui-style-generator', { 'glassmorphism-generator': 'glass', 'neumorphism-generator': 'neumorphism', 'neo-brutalism-generator': 'brutalism' }); m('shadow-generator', { 'css-shadow': 'box', 'text-shadow-generator': 'text' }); m('fluid-sizing', { 'clamp-generator': 'clamp', 'responsive-font-calculator': 'font' });
m('svg-tools', { 'svg-optimizer': 'optimize', 'svg-inspector': 'inspect' }); L['svg-tools'] = { to: 'svg-tools', mode: 'convert' }; m('layout-calculators', { 'px-to-rem': 'rem', 'viewport-calculator': 'viewport', 'grid-calculator': 'grid', 'golden-ratio': 'golden', 'dpi-calculator': 'dpi' });
L['wifi-qr'] = { to: 'qr-generator', mode: 'wifi' }; L['vcard-qr'] = { to: 'qr-generator', mode: 'vcard' }; L['qr-generator'] = { to: 'qr-generator', mode: 'text' };
L['ean-barcode'] = { to: 'barcode-generator' }; L['upc-barcode'] = { to: 'barcode-generator', set: { kind: 'upca' } };
m('audio-editor', { 'audio-trimmer': 'trim', 'audio-speed': 'speed', 'audio-tempo': 'tempo', 'audio-pitch': 'pitch', 'audio-volume': 'volume', 'audio-fade': 'fade', 'normalize-audio': 'normalize', 'reverse-audio': 'reverse', 'stereo-to-mono': 'mono', 'remove-silence': 'silence', 'audio-converter': 'convert' });
m('audio-inspector', { 'audio-waveform': 'waveform', 'audio-spectrogram': 'spectrogram' }); L['audio-inspector'] = { to: 'audio-inspector', mode: 'inspect' }; m('sound-generator', { 'tone-generator': 'tone', 'noise-generator': 'noise', 'binaural-beats': 'binaural', 'frequency-sweep': 'sweep', 'dtmf-generator': 'dtmf' });
m('password-generator', { 'password-generator': 'password', 'passphrase-generator': 'passphrase', 'pin-generator': 'pin' }); L['random-hex'] = { to: 'token-generator', fn: o => ({ kind: 'hex', bytes: o.bytes, n: o.n, prefix: '' }) };
m('file-encryption', { 'encrypt-file': 'encrypt', 'decrypt-file': 'decrypt' }); L['ssh-key-generator'] = { to: 'key-pair-generator' }; L['rsa-key-generator'] = { to: 'key-pair-generator' };
m('totp-generator', { 'totp-generator': 'code' });
m('pdf-pages', { 'pdf-extract': 'extract', 'pdf-delete-pages': 'delete', 'pdf-reorder': 'reorder', 'pdf-reverse': 'reverse', 'pdf-duplicate': 'duplicate', 'pdf-rotate': 'rotate', 'pdf-odd-even': 'oddeven' });
m('pdf-page-size', { 'pdf-crop': 'crop', 'pdf-resize': 'resize', 'pdf-margins': 'margins' }); m('pdf-layout', { 'pdf-nup': 'nup', 'pdf-booklet': 'booklet' }); m('pdf-stamp', { 'pdf-watermark': 'watermark', 'pdf-page-numbers': 'numbers', 'pdf-header-footer': 'headfoot', 'pdf-add-date': 'date', 'pdf-bates': 'bates' });
m('pdf-clean', { 'pdf-compress': 'compress', 'pdf-flatten': 'flatten', 'pdf-remove-metadata': 'meta', 'pdf-delete-blank': 'blank' }); m('pdf-security', { 'pdf-protect': 'protect', 'pdf-unlock': 'unlock', 'pdf-change-password': 'change', 'pdf-restrict': 'restrict' });
m('pdf-inspector', { 'pdf-inspector': 'overview', 'pdf-page-counter': 'count', 'pdf-page-dimensions': 'sizes', 'pdf-fonts': 'fonts', 'pdf-structure': 'structure', 'pdf-size-analyzer': 'space', 'pdf-version': 'version', 'pdf-color-space': 'colors', 'pdf-attachments': 'attachments' });
m('pdf-text', { 'pdf-to-text': 'text', 'pdf-word-counter': 'text', 'pdf-to-html': 'html' }); m('text-to-pdf', { 'text-to-pdf': 'text', 'markdown-to-pdf': 'markdown', 'html-to-pdf': 'html' });
L['zip-browser'] = { to: 'zip-tool', mode: 'extract' }; L['zip-create'] = { to: 'zip-tool', mode: 'create' }; m('file-inspector', { 'file-type-detector': 'detect', 'file-inspector': 'inspect' }); m('file-size-analyzer', { 'file-size-analyzer': 'files', 'folder-inspector': 'folder' });

/** Resolve an old (or current) tool id plus old-style options to the real def and full options. */
export function resolveTool(id: string, o: O = {}): { def: ToolDef; opts: ToolOpts } {
  const l = L[id], def = getTool(l?.to ?? id)!;
  if (!def) throw new Error('No such tool: ' + id);
  const opts: ToolOpts = { ...defaultOpts(def) };
  if (l?.fn) return { def, opts: { ...opts, ...l.fn(o) } };
  if (l?.mode && def.modeOpts) {
    opts.mode = l.mode;
    for (const [k, v] of Object.entries(o)) opts[def.modeOpts[l.mode].includes(k) ? `${l.mode}.${k}` : k] = v;
    for (const [k, v] of Object.entries(l.set ?? {})) opts[k] = v;
  } else Object.assign(opts, o, l?.set ?? {});
  return { def, opts };
}
export const legacyIds = Object.keys(L);
