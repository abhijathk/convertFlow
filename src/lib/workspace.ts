// ── Workspace export / import ────────────────────────────────────────────────
// Snapshots the entire convertFlow workspace (all `dataprep*` localStorage
// keys) into one portable JSON file and restores it. Store-agnostic: it copies
// raw persisted state, so new stores are captured automatically without any
// per-store wiring. The HF Hub token is a credential and is never exported.

export const WORKSPACE_APP = 'convertflow-workspace';
export const WORKSPACE_VERSION = 1;

// Credentials / device-specific keys excluded from export.
const EXCLUDED_KEYS = new Set(['dataprep:hf-token']);

const KEY_PREFIX = 'dataprep';

export interface WorkspaceFile {
  app: string;
  version: number;
  exportedAt: string;
  keyCount: number;
  data: Record<string, string>;
}

export interface ImportResult {
  restored: number;
  skipped: number;
}

/** Build a workspace object from a raw key→value map (pure, testable). */
export function buildWorkspace(entries: Record<string, string>, exportedAt: string): WorkspaceFile {
  const data: Record<string, string> = {};
  for (const [k, v] of Object.entries(entries)) {
    if (!k.startsWith(KEY_PREFIX)) continue;
    if (EXCLUDED_KEYS.has(k)) continue;
    data[k] = v;
  }
  return {
    app: WORKSPACE_APP,
    version: WORKSPACE_VERSION,
    exportedAt,
    keyCount: Object.keys(data).length,
    data,
  };
}

/** Parse + validate a workspace file's JSON text (pure, testable). */
export function parseWorkspace(json: string): WorkspaceFile {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    throw new Error('Not a valid JSON file.');
  }
  if (!parsed || typeof parsed !== 'object') throw new Error('File is not a workspace object.');
  const obj = parsed as Partial<WorkspaceFile>;
  if (obj.app !== WORKSPACE_APP) throw new Error('This is not a convertFlow workspace file.');
  if (typeof obj.version !== 'number') throw new Error('Workspace file is missing a version.');
  if (obj.version > WORKSPACE_VERSION) throw new Error(`Workspace was exported by a newer version (v${obj.version}); update convertFlow first.`);
  if (!obj.data || typeof obj.data !== 'object') throw new Error('Workspace file has no data.');
  // Only keep well-formed string entries under our prefix.
  const data: Record<string, string> = {};
  for (const [k, v] of Object.entries(obj.data)) {
    if (k.startsWith(KEY_PREFIX) && typeof v === 'string' && !EXCLUDED_KEYS.has(k)) data[k] = v;
  }
  return {
    app: obj.app,
    version: obj.version,
    exportedAt: typeof obj.exportedAt === 'string' ? obj.exportedAt : '',
    keyCount: Object.keys(data).length,
    data,
  };
}

/** Read the current workspace from localStorage and return its JSON text. */
export function exportWorkspaceJson(exportedAt: string): string {
  const entries: Record<string, string> = {};
  if (typeof localStorage !== 'undefined') {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k) continue;
      const v = localStorage.getItem(k);
      if (v != null) entries[k] = v;
    }
  }
  return JSON.stringify(buildWorkspace(entries, exportedAt), null, 2);
}

/**
 * Restore a workspace: clears existing dataprep keys (except excluded
 * credentials) and writes the imported ones. Returns counts. The caller is
 * expected to reload the page afterwards so every store rehydrates.
 */
export function importWorkspaceJson(json: string): ImportResult {
  const wf = parseWorkspace(json);
  if (typeof localStorage === 'undefined') return { restored: 0, skipped: 0 };

  // Remove current workspace keys (keep excluded credentials in place).
  const toRemove: string[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k && k.startsWith(KEY_PREFIX) && !EXCLUDED_KEYS.has(k)) toRemove.push(k);
  }
  for (const k of toRemove) localStorage.removeItem(k);

  let restored = 0;
  let skipped = 0;
  for (const [k, v] of Object.entries(wf.data)) {
    try {
      localStorage.setItem(k, v);
      restored++;
    } catch {
      skipped++;
    }
  }
  return { restored, skipped };
}
