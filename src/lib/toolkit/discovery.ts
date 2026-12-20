export const actions = {
  compare: ['csv-join-fixed-width', 'Compare spreadsheets', 'csv diff', 'compare csv', 'excel diff'],
  pivot: ['csv-studio', 'Pivot table', 'pivot', 'pivot tables'],
  merge: ['csv-studio', 'Merge tables', 'merge csv', 'stack spreadsheets'],
  split: ['csv-studio', 'Split table', 'split csv'],
  validate: ['csv-analyzer', 'Check rules', 'validate schema', 'csv rules'],
  jsonl: ['csv-json-converter', 'JSONL to CSV', 'ndjson to csv'],
  workbook: ['csv-studio', 'Excel to CSV', 'xlsx to csv', 'xls to csv'],
  excel: ['csv-studio', 'CSV to Excel', 'csv to xlsx'],
  form: ['pdf-studio', 'Fill PDF form', 'fill pdf', 'flatten pdf', 'pdf forms'],
  inspect: ['pdf-inspector', 'Check accessibility', 'pdf accessibility'],
  contacts: ['qr-generator', 'CSV to vCard', 'csv to vcf', 'contacts'],
  calendar: ['qr-generator', 'CSV to calendar', 'csv to ics', 'icalendar'],
  captions: ['subtitle-tools', 'Preview captions', 'edit captions', 'subtitle preview'],
};
export type Action = keyof typeof actions;
export const actionKeys = Object.keys(actions) as Action[];
const norm = (q: string) => q.toLowerCase().replace(/→|->/g, ' to ').trim().replace(/\s+/g, ' ');
const shortcuts: Record<string, string> = {
  'generate qr code': 'qr-generator',
  'qr code': 'qr-generator',
  'remove background': 'background-remover',
  transcribe: 'speech-to-text',
  'audio transcription': 'speech-to-text',
};
export function intent(q: string) {
  const term = norm(q);
  const action = actionKeys.find((k) => actions[k].slice(1).some((s) => norm(s) === term));
  return { action, id: action ? actions[action][0] : Object.hasOwn(shortcuts, term) ? shortcuts[term] : undefined };
}
export function queueAction(id: string, q: string, keywords: string[] = []) {
  const label = keywords.find((k) => norm(k) === norm(q));
  try {
    if (label) sessionStorage.setItem('cf-mode', JSON.stringify({ id, label }));
    else sessionStorage.removeItem('cf-mode');
  } catch {}
  const hit = intent(q);
  try {
    if (hit.id === id && hit.action) sessionStorage.setItem('cf-action', hit.action);
    else sessionStorage.removeItem('cf-action');
  } catch {}
}
export function takeAction(id: string) {
  try {
    const k = sessionStorage.getItem('cf-action') as Action;
    sessionStorage.removeItem('cf-action');
    if (actionKeys.includes(k) && actions[k][0] === id) return k;
  } catch {}
}
export const legacyKey = 'dataprep:toolkit-v1:';
export const sensitive = (id: string) =>
  /key-pair|passphrase|pin-generator|hash-generator|file-hash|classic-ciphers|http-request-code|certificate-decoder|bus-protocol-simulators|password|totp|encryption|jwt|env-compare|har-analyzer|pdf-security|qr-generator|archive-tool|web-generators|secret|token|http-client|private-key|decrypt|hmac|pgp/.test(
    id,
  );
export function cleanLegacy() {
  try {
    for (const key of Object.keys(localStorage))
      if (key.startsWith(legacyKey) && sensitive(key.slice(legacyKey.length))) localStorage.removeItem(key);
  } catch {}
}
let pending: { id: string; text: string } | undefined;
export function forward(id: string, text: string) {
  const entry = (pending = { id, text });
  setTimeout(() => {
    if (pending === entry) pending = undefined;
  }, 60000);
}
export function receive(id: string) {
  if (pending?.id === id) {
    const { text } = pending;
    pending = undefined;
    return text;
  }
  try {
    const raw = sessionStorage.getItem('cf-import');
    if (raw) {
      sessionStorage.removeItem('cf-import');
      const p = JSON.parse(raw);
      if (p.id === id && p.until > Date.now() && !sensitive(id)) return String(p.text);
    }
  } catch {}
}
export function uniqueFiles<T extends { name: string }>(files: T[]) {
  const used = new Set<string>();
  return files.map((f) => {
    const path =
      f.name
        .replaceAll('\\', '/')
        .split('/')
        .filter((p) => p && p !== '.' && p !== '..')
        .join('/') || 'result';
    const dot = path.lastIndexOf('.'),
      at = dot > path.lastIndexOf('/') + 1 ? dot : path.length;
    let name = path;
    for (let n = 2; used.has(name.toLowerCase()); n++) name = path.slice(0, at) + '-' + n + path.slice(at);
    used.add(name.toLowerCase());
    return { ...f, name };
  });
}

export function takeMode(id: string, choices?: { label: string; value: string }[]) {
  try {
    const raw = sessionStorage.getItem('cf-mode');
    sessionStorage.removeItem('cf-mode');
    if (!raw) return;
    const entry = JSON.parse(raw);
    if (entry.id === id) return choices?.find((c) => norm(c.label) === norm(entry.label))?.value;
  } catch {}
}
const flows = [
  [
    ['text-cleaner', 'line-tools', 'case-converter', 'find-replace', 'text-diff'],
    ['Clean text', 'Line tools', 'Change case', 'Replace', 'Compare'],
  ],
  [
    ['json-formatter', 'json-diff', 'json-schema', 'json-flatten'],
    ['Format JSON', 'Compare JSON', 'Schema', 'Flatten'],
  ],
  [
    ['caption-formatter', 'social-character-counter', 'thread-splitter', 'hashtag-formatter'],
    ['Format caption', 'Count characters', 'Split thread', 'Hashtags'],
  ],
  [
    ['csv-studio', 'csv-cleaner', 'csv-analyzer'],
    ['CSV Studio', 'Clean CSV', 'Analyse CSV'],
  ],
];
export function relatedActions(id: string) {
  const flow = flows.find(([ids]) => ids.includes(id));
  if (!flow) return [];
  return flow[0].map((target, i) => ({ target, label: flow[1][i] })).filter((t) => t.target !== id);
}
