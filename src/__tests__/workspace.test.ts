import { describe, it, expect } from 'vitest';
import {
  buildWorkspace,
  parseWorkspace,
  exportWorkspaceJson,
  importWorkspaceJson,
  WORKSPACE_APP,
  WORKSPACE_VERSION,
} from '../lib/workspace';

describe('buildWorkspace', () => {
  it('includes only dataprep keys and excludes the HF token', () => {
    const wf = buildWorkspace({
      'dataprep:convert-state-v1': '{"a":1}',
      'dataprep-theme': 'dark',
      'dataprep:hf-token': 'secret',
      'unrelated-key': 'nope',
    }, '2026-07-08T00:00:00Z');
    expect(wf.app).toBe(WORKSPACE_APP);
    expect(wf.version).toBe(WORKSPACE_VERSION);
    expect(Object.keys(wf.data).sort()).toEqual(['dataprep-theme', 'dataprep:convert-state-v1']);
    expect(wf.data).not.toHaveProperty('dataprep:hf-token');
    expect(wf.data).not.toHaveProperty('unrelated-key');
    expect(wf.keyCount).toBe(2);
  });
});

describe('parseWorkspace', () => {
  it('round-trips a built workspace', () => {
    const json = JSON.stringify(buildWorkspace({ 'dataprep:region': 'AU' }, 'now'));
    const wf = parseWorkspace(json);
    expect(wf.data).toEqual({ 'dataprep:region': 'AU' });
  });

  it('rejects non-JSON', () => {
    expect(() => parseWorkspace('not json')).toThrow();
  });

  it('rejects a file with the wrong app marker', () => {
    expect(() => parseWorkspace(JSON.stringify({ app: 'something-else', version: 1, data: {} }))).toThrow(/not a convertFlow/i);
  });

  it('rejects a newer schema version', () => {
    expect(() => parseWorkspace(JSON.stringify({ app: WORKSPACE_APP, version: WORKSPACE_VERSION + 1, data: {} }))).toThrow(/newer version/i);
  });

  it('drops the HF token even if present in the file', () => {
    const wf = parseWorkspace(JSON.stringify({
      app: WORKSPACE_APP, version: WORKSPACE_VERSION,
      data: { 'dataprep:convert-state-v1': '{}', 'dataprep:hf-token': 'leak' },
    }));
    expect(wf.data).not.toHaveProperty('dataprep:hf-token');
    expect(wf.data).toHaveProperty('dataprep:convert-state-v1');
  });
});

describe('export/import round-trip via localStorage', () => {
  it('exports current keys and re-imports them, preserving the HF token in place', () => {
    localStorage.clear();
    localStorage.setItem('dataprep:convert-state-v1', '{"lines":3}');
    localStorage.setItem('dataprep-theme', 'light');
    localStorage.setItem('dataprep:hf-token', 'keep-me');
    localStorage.setItem('other-app', 'untouched');

    const json = exportWorkspaceJson('2026-07-08T00:00:00Z');
    const wf = parseWorkspace(json);
    expect(wf.data['dataprep:convert-state-v1']).toBe('{"lines":3}');
    expect(wf.data).not.toHaveProperty('dataprep:hf-token');

    // Mutate state, then import to restore.
    localStorage.setItem('dataprep:convert-state-v1', '{"lines":999}');
    const result = importWorkspaceJson(json);
    expect(result.restored).toBe(2);
    expect(localStorage.getItem('dataprep:convert-state-v1')).toBe('{"lines":3}');
    expect(localStorage.getItem('dataprep-theme')).toBe('light');
    // token untouched by import, unrelated app key untouched
    expect(localStorage.getItem('dataprep:hf-token')).toBe('keep-me');
    expect(localStorage.getItem('other-app')).toBe('untouched');
  });

  it('preserves unselected stores and ignores unrecognised entries',()=>{
    localStorage.clear();
    localStorage.setItem('dataprep:stale','old');
    const json=JSON.stringify(buildWorkspace({'dataprep:region':'AU','dataprep:unknown':'secret'},'now'));
    importWorkspaceJson(json);
    expect(localStorage.getItem('dataprep:stale')).toBe('old');
    expect(localStorage.getItem('dataprep:region')).toBe('AU');
    expect(localStorage.getItem('dataprep:unknown')).toBeNull();
  });
  it('rejects empty, malformed and credential-only backups',()=>{
    for(const data of [{},[],{'dataprep:appSettings':'invalid'},{'dataprep:appSettings':'{"openaiApiKey":"a"}'},{'cf-sheet-v1':'{}'}]){
      expect(()=>parseWorkspace(JSON.stringify({app:WORKSPACE_APP,version:1,data}))).toThrow();
    }
  });
  it('strips both legacy credentials in both directions',()=>{
    const data={'dataprep:appSettings':JSON.stringify({openaiApiKey:'MARKER',anthropicApiKey:'MARKER',unknown:'MARKER',editorFontSize:16})};
    expect(JSON.stringify(buildWorkspace(data,'now'))).not.toContain('MARKER');
    expect(JSON.stringify(parseWorkspace(JSON.stringify({app:WORKSPACE_APP,version:1,data})))).not.toContain('MARKER');
  });
});
