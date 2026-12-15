import type { JSONContent } from '@tiptap/core';

export function mergeDocument(template: JSONContent, rows: Record<string, string>[]) {
  const result: JSONContent = { type: 'doc', content: [] };
  for (const row of rows) {
    if (result.content!.length) result.content!.push({ type: 'pageBreak' });
    const copy = structuredClone(template);
    function fill(node: JSONContent) {
      if (node.text) node.text = node.text.replace(/«([^»]+)»/g, (match, name) => row[name] ?? match) || ' ';
      node.content?.forEach(fill);
    }
    fill(copy);
    result.content!.push(...(copy.content || []));
  }
  return result;
}

export function parseRows(text: string) {
  const delimiter = text.split(/\r?\n/)[0].includes('\t') ? '\t' : ',';
  const rows: string[][] = [];
  let field = '',
    row: string[] = [],
    quoted = false;
  for (let i = 0; i <= text.length; i++) {
    const ch = text[i] ?? '\n';
    if (ch === '"') {
      if (quoted && text[i + 1] === '"') {
        field += '"';
        i++;
      } else quoted = !quoted;
    } else if (!quoted && (ch === delimiter || ch === '\n')) {
      row.push(field.trim());
      field = '';
      if (ch === '\n') {
        if (row.some(Boolean)) rows.push(row);
        row = [];
      }
    } else field += ch;
  }
  const names = rows.shift() ?? [];
  if (
    quoted ||
    !names.length ||
    names.some((n) => !n) ||
    new Set(names).size !== names.length ||
    rows.some((row) => row.length !== names.length)
  )
    return [];
  return rows.map((row) => Object.fromEntries(names.map((name, i) => [name, row[i]])));
}

interface SpeechInput {
  start(): void;
  stop(): void;
  continuous: boolean;
  lang: string;
  onend: () => void;
  onerror: (e: { error: string }) => void;
  onresult: (e: { resultIndex: number; results: SpeechRecognitionResultList }) => void;
}
export function dictate(box: HTMLElement, insert: (value: string) => void) {
  const browser = window as Window & {
    SpeechRecognition?: new () => SpeechInput;
    webkitSpeechRecognition?: new () => SpeechInput;
  };
  const Speech = browser.SpeechRecognition || browser.webkitSpeechRecognition;
  if (!Speech) {
    box.textContent = 'Speech recognition is unavailable in this browser.';
    return;
  }
  const info = document.createElement('p');
  info.textContent = 'Your browser may send audio to its speech service. Review the transcript before inserting it.';
  const text = document.createElement('textarea');
  text.setAttribute('aria-label', 'Transcript');
  const listen = document.createElement('button');
  listen.textContent = 'Start listening';
  const add = document.createElement('button');
  add.textContent = 'Insert transcript';
  box.append(info, text, listen, add);
  const speech = new Speech();
  speech.lang = navigator.language;
  speech.continuous = true;
  let listening = false;
  speech.onresult = (e) => {
    for (let i = e.resultIndex; i < e.results.length; i++)
      if (e.results[i].isFinal) text.value += e.results[i][0].transcript + ' ';
  };
  speech.onerror = (e) => (info.textContent = 'Speech recognition stopped. ' + e.error);
  speech.onend = () => {
    listening = false;
    listen.textContent = 'Start listening';
  };
  listen.onclick = () => {
    if (listening) speech.stop();
    else {
      speech.start();
      listening = true;
      listen.textContent = 'Stop listening';
    }
  };
  const dialog = box.closest('dialog')!;
  dialog.addEventListener('close', () => speech.stop(), { once: true });
  add.onclick = () => {
    if (text.value.trim()) {
      dialog.close();
      insert(text.value);
    }
  };
}

export function mergeProblems(template: string, rows: Record<string, string>[]) {
  const names = new Set(Array.from(template.matchAll(/«([^»]+)»/g), (match) => match[1]));
  const issues: string[] = [];
  if (!names.size) issues.push('Insert at least one merge field.');
  for (const name of names) {
    if (!rows.length || !Object.hasOwn(rows[0], name)) {
      issues.push('Missing column: ' + name);
      continue;
    }
    const missing: number[] = [];
    rows.forEach((row, i) => {
      if (!row[name]?.trim()) missing.push(i + 1);
    });
    if (missing.length)
      issues.push(name + ' is empty in records ' + missing.slice(0, 10).join(', ') + (missing.length > 10 ? '…' : ''));
  }
  return issues;
}
