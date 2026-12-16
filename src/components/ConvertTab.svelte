<script lang="ts">
  import DataIcon from './DataIcon.svelte';
  import { onMount, onDestroy } from 'svelte';
  import { convertState, type DatasetFile, type ExportFormat } from '../stores/convertState';
  import { shellState, openPalette, clearPaletteAction, consumePendingConvertSource, setTab, convertStatsOpen, convertViewerOpen, convertHfDialogOpen, pushFinetuneProvider, magpieDialogOpen } from '../stores/shellState';
  import { openFile as openInEditorTab, openFileWithSplitPane, splitPaneInitialPreview, openFile, pendingJump } from '../stores/editorState';
  import { isMac } from '../lib/platform';
  import { analytics } from '../lib/analytics';
  import { t as tr } from '../lib/i18n';
  import EditorIsland from './EditorIsland.svelte';
  import ConvertToolbar from './ConvertToolbar.svelte';
  import ConvertProblemsPanel from './ConvertProblemsPanel.svelte';
  import ConvertImportPanel from './ConvertImportPanel.svelte';
  import ConvertJsonlPrep from './ConvertJsonlPrep.svelte';
  import ConvertDatasetPanel from './ConvertDatasetPanel.svelte';
  import ChunkTrustStrip from './ChunkTrustStrip.svelte';
  import HfHubPushDialog from './HfHubPushDialog.svelte';
  import PushFinetuneDialog from './PushFinetuneDialog.svelte';
  import MagpieGenerateDialog from './MagpieGenerateDialog.svelte';
  import ConvertStatsPanel from './ConvertStatsPanel.svelte';
  import ConversationViewer from './ConversationViewer.svelte';
  import { validateJsonl } from '../lib/validate';
  import { approximateTokens } from '../lib/tokenize';
  import { calculateTrainingCost } from '../lib/pricing';
  import { encodeConvertShare, decodeShareFragment } from '../lib/share-url';
  import presetsData from '../data/presets.json';
  import { appSettings } from '../stores/appSettings';
  import type { Preset } from '../lib/validate';
  import type { TokenizeMessage, TokenizeResponse } from '../lib/tokenize';
  import {
    buildExportContent as libBuildExportContent,
    extractMessages as libExtractMessages,
    asChunks as libAsChunks,
  } from '../lib/format-convert';
  import { convertPrepState } from '../stores/convertPrepState';
  import { fileToConversationalJsonl, fileToConversationalJsonlMulti, datasetJsonlFromFile } from '../lib/convert-import';
  import { get } from 'svelte/store';

  let editorRef: EditorIsland | undefined = $state();
  let validateTimer: ReturnType<typeof setTimeout> | undefined;
  let tokenizeWorker: Worker | undefined;
  let copyFeedback = $state('');
  let translating = $state(false);
  let translateProgress = $state(0);
  let translateError = $state('');

  // Opt-in content translation (Settings → Language). Translates the editor's
  // current text into the selected locale with a local model, then updates the
  // displayed content. Guarded by appSettings.translateContent in the toolbar.
  async function translateEditorContent() {
    const text = $convertState.editorContent;
    if (!text.trim() || translating) return;
    translating = true;
    translateProgress = 0;
    translateError = '';
    try {
      const { translateText } = await import('../lib/translate');
      const translated = await translateText(text, $appSettings.locale, (pct) => { translateProgress = pct; });
      suppressNextChange = true;
      editorRef?.setValue(translated);
      handleEditorChange(translated);
    } catch (e) {
      translateError = e instanceof Error ? e.message : String(e);
      console.error('[translate]', e);
    } finally {
      translating = false;
      translateProgress = 0;
    }
  }
  let copyTimer: ReturnType<typeof setTimeout> | undefined;
  let showImportPanel = $state(false);
  let pendingImportFiles = $state<File[] | null>(null);
  let isDraggingFile = $state(false);
  let suppressNextChange = false;
  let selectedDatasetFileId = $state<string | undefined>(undefined);
  let pendingFormat = $state<ExportFormat | null>(null);
  let confirmingClearDataset = $state(false);
  let pendingRemoveFileId = $state<string | null>(null);
  let filenameDialog = $state<{ type: 'combined' | 'zip'; ext: string; blob: Blob } | null>(null);
  let showHfDialog = $derived($convertHfDialogOpen);
  let statsOpen = $derived($convertStatsOpen);
  let viewerOpen = $derived($convertViewerOpen);
  let filenameInput = $state('');
  let pendingPreset = $state<string | null>(null);
  let pendingPresetErrorDelta = $state(0);

  function getTokenizeWorker(): Worker {
    if (!tokenizeWorker) {
      tokenizeWorker = new Worker(
        new URL('../workers/tokenize.worker.ts', import.meta.url),
        { type: 'module' }
      );
      tokenizeWorker.onmessage = (e: MessageEvent<TokenizeResponse>) => {
        if (e.data.exact) {
          convertState.update(s => ({ ...s, exactTokens: e.data.tokens }));
          analytics.exactCalculated(e.data.tokens);
        }
      };
    }
    return tokenizeWorker;
  }

  function getPreset(id: string): Preset {
    return (presetsData.find((p) => p.id === id) ?? presetsData[0]) as Preset;
  }

  function processContent(content: string, presetId: string) {
    if (!content.trim()) {
      convertState.update((s) => ({
        ...s,
        lineCount: 0,
        approximateTokens: null,
        exactTokens: null,
        cost: null,
        errors: [],
      }));
      return;
    }

    const preset = getPreset(presetId);
    const tokens = approximateTokens(content);
    const cost = calculateTrainingCost(tokens, preset);
    const nonEmptyLines = content.split('\n').filter((l) => l.trim()).length;

    convertState.update((s) => ({
      ...s,
      lineCount: nonEmptyLines,
      approximateTokens: tokens,
      cost,
      exactTokens: null,
    }));

    if (validateTimer) clearTimeout(validateTimer);
    validateTimer = setTimeout(() => {
      const errors = validateJsonl(content, preset);
      convertState.update((s) => ({ ...s, errors }));
    }, 200);
  }

  let wasEmpty = true;

  function handleEditorChange(content: string) {
    if (suppressNextChange) { suppressNextChange = false; return; }
    convertState.update((s) => ({ ...s, editorContent: content }));
    const isEmpty = !content.trim();
    if (wasEmpty && !isEmpty) {
      const lines = content.split('\n').filter(l => l.trim()).length;
      analytics.datasetPasted(lines, $convertState.presetId);
    }
    wasEmpty = isEmpty;
    processContent(content, $convertState.presetId);
  }

  function openProblemInEditor(line: number) {
    const fileId = openFile('dataset.jsonl', $convertState.editorContent);
    pendingJump.set({ fileId, line });
    setTab('editor');
  }

  // ── Sampling ──────────────────────────────────────────────────────────────

  let SAMPLE_THRESHOLD = $derived($appSettings.convertSampleThreshold);
  const SAMPLE_HEAD = 50;
  const SAMPLE_TAIL = 50;

  function buildSampleDisplay(lines: string[]): string {
    const head = lines.slice(0, SAMPLE_HEAD);
    const tail = lines.slice(lines.length - SAMPLE_TAIL);
    const hidden = lines.length - SAMPLE_HEAD - SAMPLE_TAIL;
    return head.join('\n') + `\n…(${hidden} records hidden)…\n` + tail.join('\n');
  }

  function isSampled(): boolean {
    return $convertState.editorDisplayOverride !== null;
  }

  function clearSample() {
    const full = $convertState.editorContent;
    convertState.update(s => ({ ...s, editorDisplayOverride: null }));
    suppressNextChange = true;
    editorRef?.setValue(full);
  }

  function editFullInEditor() {
    const full = $convertState.editorContent;
    const selectedFile = $convertState.datasetFiles.find(f => f.id === selectedDatasetFileId);
    const name = selectedFile?.name ?? 'dataset.jsonl';
    openInEditorTab(name, full);
    setTab('editor');
  }

  // ── Dataset management ────────────────────────────────────────────────────

  function showFile(file: DatasetFile) {
    selectedDatasetFileId = file.id;
    const lines = file.content.split('\n').filter(l => l.trim());
    if (lines.length > SAMPLE_THRESHOLD) {
      const display = buildSampleDisplay(lines);
      convertState.update(s => ({ ...s, editorContent: file.content, editorDisplayOverride: display }));
      suppressNextChange = true;
      editorRef?.setValue(display);
      processContent(file.content, $convertState.presetId);
    } else {
      convertState.update(s => ({ ...s, editorDisplayOverride: null }));
      suppressNextChange = true;
      editorRef?.setValue(file.content);
      handleEditorChange(file.content);
    }
  }

  function addToDataset(
    name: string,
    content: string,
    rawSource?: string,
    importTemplate?: import('../lib/convert-import').ImportTemplate,
    importSystemPrompt?: string,
    importChunkSize?: number,
    importPrompts?: string[],
    importPromptMode?: 'round-robin' | 'random',
    importPromptSeed?: number,
  ) {
    const lines = content.split('\n').filter(l => l.trim());
    if (lines.length === 0) return;
    const file: DatasetFile = {
      id: crypto.randomUUID(),
      name,
      lineCount: lines.length,
      status: 'done',
      content: lines.join('\n'),
      rawSource,
      importTemplate,
      importSystemPrompt,
      importChunkSize,
      importPrompts,
      importPromptMode,
      importPromptSeed,
    };
    convertState.update(s => ({ ...s, datasetFiles: [...s.datasetFiles, file] }));
    showFile(file);
  }

  function selectDatasetFile(id: string) {
    const file = $convertState.datasetFiles.find(f => f.id === id);
    if (file) showFile(file);
  }

  function removeFileFromDataset(id: string) {
    pendingRemoveFileId = id;
  }

  function confirmRemoveFile() {
    const id = pendingRemoveFileId;
    if (!id) return;
    const newFiles = $convertState.datasetFiles.filter(f => f.id !== id);
    convertState.update(s => ({ ...s, datasetFiles: newFiles }));
    if (newFiles.length > 0) {
      const next = selectedDatasetFileId === id ? newFiles[0] : newFiles.find(f => f.id === selectedDatasetFileId) ?? newFiles[0];
      showFile(next);
    } else {
      selectedDatasetFileId = undefined;
      convertState.update(s => ({ ...s, editorDisplayOverride: null, presetUnlocked: false, prepUnlocked: false }));
      suppressNextChange = true;
      editorRef?.setValue('');
      handleEditorChange('');
    }
    pendingRemoveFileId = null;
  }

  let pendingRemoveFileName = $derived(
    pendingRemoveFileId
      ? $convertState.datasetFiles.find(f => f.id === pendingRemoveFileId)?.name ?? 'this file'
      : ''
  );

  function clearDataset() {
    if ($convertState.datasetFiles.length === 0) return;
    confirmingClearDataset = true;
  }

  function confirmClearDataset() {
    convertState.update(s => ({ ...s, datasetFiles: [], editorDisplayOverride: null, presetUnlocked: false, prepUnlocked: false }));
    selectedDatasetFileId = undefined;
    suppressNextChange = true;
    editorRef?.setValue('');
    handleEditorChange('');
    confirmingClearDataset = false;
  }

  function combineDataset() {
    const files = $convertState.datasetFiles;
    if (files.length < 2) return;
    const combined = files.map(f => f.content).join('\n');
    const mergedFile: DatasetFile = {
      id: crypto.randomUUID(),
      name: 'combined',
      lineCount: combined.split('\n').filter(l => l.trim()).length,
      status: 'done',
      content: combined,
    };
    convertState.update(s => ({ ...s, datasetFiles: [mergedFile] }));
    showFile(mergedFile);
  }

  function reorderDatasetFiles(sourceId: string, targetId: string, position: 'before' | 'after') {
    convertState.update(s => {
      const files = [...s.datasetFiles];
      const srcIdx = files.findIndex(f => f.id === sourceId);
      const tgtIdx = files.findIndex(f => f.id === targetId);
      if (srcIdx === -1 || tgtIdx === -1 || srcIdx === tgtIdx) return s;
      const [moved] = files.splice(srcIdx, 1);
      const insertAt = files.findIndex(f => f.id === targetId);
      files.splice(position === 'before' ? insertAt : insertAt + 1, 0, moved);
      return { ...s, datasetFiles: files };
    });
  }

  function bulkRemoveFiles(ids: string[]) {
    const idSet = new Set(ids);
    convertState.update(s => {
      const newFiles = s.datasetFiles.filter(f => !idSet.has(f.id));
      return { ...s, datasetFiles: newFiles };
    });
    const remaining = $convertState.datasetFiles;
    if (remaining.length > 0) {
      const next = remaining.find(f => !idSet.has(f.id)) ?? remaining[0];
      showFile(next);
    } else {
      selectedDatasetFileId = undefined;
      convertState.update(s => ({ ...s, editorDisplayOverride: null, presetUnlocked: false, prepUnlocked: false }));
      suppressNextChange = true;
      editorRef?.setValue('');
      handleEditorChange('');
    }
  }

  function bulkCombineFiles(ids: string[]) {
    const files = $convertState.datasetFiles;
    const toMerge = ids.map(id => files.find(f => f.id === id)).filter((f): f is DatasetFile => !!f);
    if (toMerge.length < 2) return;
    const combined = toMerge.map(f => f.content).join('\n');
    const mergedFile: DatasetFile = {
      id: crypto.randomUUID(),
      name: toMerge.map(f => f.name.replace(/\.[^.]+$/, '')).join('+'),
      lineCount: combined.split('\n').filter(l => l.trim()).length,
      status: 'done',
      content: combined,
    };
    const idSet = new Set(ids);
    convertState.update(s => ({
      ...s,
      datasetFiles: [...s.datasetFiles.filter(f => !idSet.has(f.id)), mergedFile],
    }));
    showFile(mergedFile);
  }

  // ─────────────────────────────────────────────────────────────────────────

  function handleFormatChange(id: ExportFormat) {
    if (id === $convertState.exportFormat) return;
    if ($convertState.editorContent.trim()) {
      pendingFormat = id;
    } else {
      convertState.update(s => ({ ...s, exportFormat: id }));
    }
  }

  function confirmClearAndSwitch() {
    if (!pendingFormat) return;
    convertState.update(s => ({ ...s, exportFormat: pendingFormat!, datasetFiles: [], editorDisplayOverride: null }));
    pendingFormat = null;
    selectedDatasetFileId = undefined;
    suppressNextChange = true;
    editorRef?.setValue('');
    handleEditorChange('');
  }

  function handlePresetChange(newPresetId: string) {
    const content = $convertState.editorContent;
    // Always confirm when there's an active dataset — switching the preset
    // means the output must be re-generated against new rules. The user can
    // cancel to revert the dropdown back to the previous preset.
    if (content.trim()) {
      const newPreset = getPreset(newPresetId);
      const newErrors = validateJsonl(content, newPreset);
      const currentCount = $convertState.errors.length;
      pendingPreset = newPresetId;
      pendingPresetErrorDelta = newErrors.length - currentCount;
      return;
    }
    applyPresetChange(newPresetId);
  }

  // If the auto-lock fires (or the user manually re-locks) while a preset
  // switch confirmation is open, treat it as an implicit cancel — close the
  // dialog AND revert the dropdown to the original preset.
  $effect(() => {
    if (!$convertState.presetUnlocked && pendingPreset) {
      pendingPreset = null;
      pendingPresetErrorDelta = 0;
      convertState.update(s => ({ ...s, presetSelectVersion: s.presetSelectVersion + 1 }));
    }
  });

  async function regenerateAllFromOriginals(_newPresetId: string): Promise<{ regenerated: number; skipped: number }> {
    const files = $convertState.datasetFiles;

    let regenerated = 0;
    let skipped = 0;

    const updatedFiles: DatasetFile[] = files.map((f) => {
      if (!f.rawSource) {
        skipped++;
        return f; // pasted JSONL — keep as-is
      }
      try {
        const tmpl = f.importTemplate ?? 'qa';
        const size = f.importChunkSize ?? 512;
        let newJsonl: string;

        if (f.importPromptMode && f.importPrompts && f.importPrompts.length >= 2) {
          newJsonl = fileToConversationalJsonlMulti(
            f.rawSource,
            tmpl,
            {
              mode: f.importPromptMode,
              seed: f.importPromptSeed,
              prompts: f.importPrompts,
            },
            size,
          );
        } else {
          const prompt = f.importSystemPrompt ?? 'You are a helpful assistant.';
          newJsonl = fileToConversationalJsonl(f.rawSource, tmpl, prompt, size);
        }

        regenerated++;
        return {
          ...f,
          content: newJsonl,
          lineCount: newJsonl ? newJsonl.split('\n').filter(l => l.trim()).length : 0,
          status: 'done' as const,
        };
      } catch (err) {
        return { ...f, status: 'error' as const, error: String(err) };
      }
    });

    const combined = updatedFiles.map(f => f.content).filter(Boolean).join('\n');
    convertState.update(s => ({ ...s, datasetFiles: updatedFiles, editorContent: combined }));

    // Refresh the editor display to reflect the new content.
    suppressNextChange = true;
    editorRef?.setValue(combined);

    return { regenerated, skipped };
  }

  function applyProviderDefaults(presetId: string) {
    const settings = get(appSettings);
    const preset = getPreset(presetId);
    const provider = preset.provider;
    const template = settings.defaultTemplateByProvider[provider] as ('qa' | 'context-answer' | 'instruct') | undefined;
    const chunkSize = settings.defaultChunkSizeByProvider[provider];
    if (!template && !chunkSize) return;
    // Don't override when data already exists in the dataset.
    if ($convertState.lineCount > 0) return;
    convertPrepState.update(s => ({
      ...s,
      ...(template ? { template, userEditedPrompt: false } : {}),
      ...(chunkSize ? { chunkSize } : {}),
    }));
  }

  async function applyPresetChange(newPresetId: string) {
    convertState.update((s) => ({ ...s, presetId: newPresetId, exactTokens: null }));
    analytics.presetSwitched(newPresetId);

    // Apply per-provider defaults (template/chunk-size) when dataset is empty.
    applyProviderDefaults(newPresetId);

    // Regenerate from the original uploaded documents if we have them.
    const hasRawSources = $convertState.datasetFiles.some(f => !!f.rawSource);
    if (hasRawSources) {
      const result = await regenerateAllFromOriginals(newPresetId);
      if (result.skipped > 0) {
        console.info(`Regenerated ${result.regenerated} file(s); skipped ${result.skipped} pasted-JSONL file(s) — no rawSource to re-process.`);
      }
    }

    const content = $convertState.editorContent;
    if (content.trim()) processContent(content, newPresetId);
  }

  async function confirmPresetSwitch() {
    if (!pendingPreset) return;
    const id = pendingPreset;
    pendingPreset = null;
    pendingPresetErrorDelta = 0;
    await applyPresetChange(id);
  }

  function cancelPresetSwitch() {
    pendingPreset = null;
    pendingPresetErrorDelta = 0;
    // Force the toolbar select to re-paint with the (unchanged) store value
    // so the dropdown visually reverts to the previous preset.
    convertState.update(s => ({ ...s, presetSelectVersion: s.presetSelectVersion + 1 }));
  }

  function handleExactTokens() {
    const state = $convertState;
    if (!state.approximateTokens || !state.editorContent.trim()) return;
    const preset = getPreset(state.presetId);
    const msg: TokenizeMessage = {
      type: 'exact',
      text: state.editorContent,
      encoding: preset.tokenizer?.encoding ?? null,
    };
    getTokenizeWorker().postMessage(msg);
  }

  // ── Helpers (re-exported from src/lib/format-convert.ts) ────────────────
  const extractMessages = libExtractMessages;
  const asChunks = libAsChunks;

  // ── Multi-format export ───────────────────────────────────────────────────

  function buildExportContent(format: string): string {
    return libBuildExportContent($convertState.editorContent, format as any, $convertState.formatSettings);
  }

  // ── Parquet: lazy-loaded binary download ──────────────────────────────────

  async function downloadParquet() {
    const content = $convertState.editorContent;
    const lines = content.split('\n').filter(l => l.trim());
    if (lines.length === 0) return;

    const chunks = asChunks(content);

    const { tableFromArrays, tableToIPC } = await import('apache-arrow');
    const parquetWasm = await import('parquet-wasm/esm/parquet_wasm.js');
    await parquetWasm.default();

    let arrowTable;
    if (chunks) {
      arrowTable = tableFromArrays({
        chunk_index: Int32Array.from(chunks.map(c => c.chunk_index)),
        content: chunks.map(c => c.content),
      });
    } else {
      const exampleIds: number[] = [];
      const turns: number[] = [];
      const roles: string[] = [];
      const contents: string[] = [];

      lines.forEach((line, exIdx) => {
        try {
          const obj = JSON.parse(line) as Record<string, unknown>;
          const msgs = extractMessages(obj);
          msgs.forEach((m, turnIdx) => {
            exampleIds.push(exIdx);
            turns.push(turnIdx);
            roles.push(m.role);
            contents.push(m.content);
          });
          if (msgs.length === 0) {
            exampleIds.push(exIdx);
            turns.push(0);
            roles.push('unknown');
            contents.push(line);
          }
        } catch {
          exampleIds.push(exIdx);
          turns.push(0);
          roles.push('unknown');
          contents.push(line);
        }
      });

      arrowTable = tableFromArrays({
        example_id: Int32Array.from(exampleIds),
        turn: Int32Array.from(turns),
        role: roles,
        content: contents,
      });
    }

    const ipcBytes = tableToIPC(arrowTable, 'stream');
    const wasmTable = parquetWasm.Table.fromIPCStream(ipcBytes);
    const { compression } = $convertState.formatSettings.parquet;
    let parquetBytes: Uint8Array;
    try {
      const writerProps = new parquetWasm.WriterPropertiesBuilder().setCompression(
        compression === 'snappy' ? parquetWasm.Compression.SNAPPY
        : compression === 'gzip' ? parquetWasm.Compression.GZIP
        : parquetWasm.Compression.UNCOMPRESSED
      ).build();
      parquetBytes = parquetWasm.writeParquet(wasmTable, writerProps);
    } catch {
      parquetBytes = parquetWasm.writeParquet(wasmTable);
    }

    const blob = new Blob([parquetBytes], { type: 'application/octet-stream' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'dataset.parquet';
    a.click();
    URL.revokeObjectURL(url);
  }

  // ── Extension + MIME helpers ──────────────────────────────────────────────

  function getExtension(format: string): string {
    const map: Record<string, string> = {
      jsonl: 'jsonl',
      json: 'json',
      csv: 'csv',
      tsv: 'tsv',
      parquet: 'parquet',
      md: 'md',
      txt: 'txt',
      alpaca: 'jsonl',
      sharegpt: 'jsonl',
    };
    return map[format] ?? 'txt';
  }

  function getMime(format: string): string {
    const map: Record<string, string> = {
      jsonl: 'application/jsonlines',
      json: 'application/json',
      csv: 'text/csv',
      tsv: 'text/tab-separated-values',
      parquet: 'application/octet-stream',
      md: 'text/markdown',
      txt: 'text/plain',
      alpaca: 'application/jsonlines',
      sharegpt: 'application/jsonlines',
    };
    return map[format] ?? 'text/plain';
  }

  // ── Copy + Download handlers ──────────────────────────────────────────────

  function getActiveContent(): string {
    const files = $convertState.datasetFiles;
    if (files.length === 0) return $convertState.editorContent;
    if (files.length === 1) return files[0].content;
    const sel = files.find(f => f.id === selectedDatasetFileId);
    return sel ? sel.content : $convertState.editorContent;
  }

  function buildExportContentFrom(fmt: string, rawContent: string, fileFormatOverride?: ExportFormat | null): string {
    const effectiveFmt = fileFormatOverride ?? fmt;
    const original = $convertState.editorContent;
    convertState.update(s => ({ ...s, editorContent: rawContent }));
    const result = libBuildExportContent(rawContent, effectiveFmt as any, $convertState.formatSettings);
    convertState.update(s => ({ ...s, editorContent: original }));
    return result;
  }

  function openCurrentInEditor() {
    const files = $convertState.datasetFiles;
    const fmt = $convertState.exportFormat;
    type SplitFmt = 'jsonl' | 'csv' | 'json' | 'md' | 'txt' | 'alpaca' | 'sharegpt';
    const splitFmt: SplitFmt = fmt === 'parquet' ? 'jsonl' : fmt as SplitFmt;

    if (files.length > 0) {
      let isFirst = true;
      for (const f of files) {
        const src = f.rawSource?.trim() ? f.rawSource : f.content;
        if (!src?.trim()) continue;
        if (isFirst) {
          const effectiveFmt = f.formatOverride ?? splitFmt;
          const previewContent = libBuildExportContent(f.content, effectiveFmt as any, $convertState.formatSettings);
          const fileId = openFileWithSplitPane(f.name, src, effectiveFmt as SplitFmt);
          splitPaneInitialPreview.set({ fileId, format: effectiveFmt as SplitFmt, content: previewContent });
          isFirst = false;
        } else {
          openInEditorTab(f.name, src);
        }
      }
      if (isFirst) {
        const content = $convertState.editorContent;
        if (!content.trim()) return;
        openFileWithSplitPane('dataset.jsonl', content, splitFmt);
      }
    } else {
      const content = $convertState.editorContent;
      if (!content.trim()) return;
      openFileWithSplitPane('dataset.jsonl', content, splitFmt);
    }

    setTab('editor');
  }

  function copyExport() {
    const fmt = $convertState.exportFormat;
    if (fmt === 'parquet') return;
    const raw = getActiveContent();
    const text = buildExportContentFrom(fmt, raw);
    if (!text.trim()) return;
    navigator.clipboard.writeText(text).then(() => {
      if (copyTimer) clearTimeout(copyTimer);
      copyFeedback = 'copied';
      copyTimer = setTimeout(() => (copyFeedback = ''), 2000);
    });
  }

  function makeTimestamp(): string {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}_${String(now.getHours()).padStart(2,'0')}-${String(now.getMinutes()).padStart(2,'0')}-${String(now.getSeconds()).padStart(2,'0')}`;
  }

  async function downloadZip() {
    const globalFmt = $convertState.exportFormat;
    const files = $convertState.datasetFiles;
    if (files.length === 0) return;
    const { buildZip } = await import('../lib/zip');
    const entries = files.map(f => {
      const fmt = f.formatOverride ?? globalFmt;
      const ext = getExtension(fmt);
      return {
        name: f.name.replace(/\.[^.]+$/, '') + '.' + ext,
        content: buildExportContentFrom(fmt, f.content, f.formatOverride),
      };
    });
    const blob = buildZip(entries);
    filenameInput = `dataset_${makeTimestamp()}`;
    filenameDialog = { type: 'zip', ext: 'zip', blob };
  }

  function downloadExport() {
    const fmt = $convertState.exportFormat;

    if (fmt === 'parquet') {
      downloadParquet();
      return;
    }

    const text = buildExportContent(fmt);
    if (!text.trim()) return;

    const ext = fmt === 'alpaca' || fmt === 'sharegpt' ? 'jsonl' : getExtension(fmt);
    const blob = new Blob([text], { type: getMime(fmt) });
    filenameInput = `dataset_${makeTimestamp()}`;
    filenameDialog = { type: 'combined', ext, blob };
  }

  function confirmFilenameDownload() {
    if (!filenameDialog) return;
    const name = (filenameInput.trim() || `dataset_${makeTimestamp()}`) + '.' + filenameDialog.ext;
    const url = URL.createObjectURL(filenameDialog.blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    URL.revokeObjectURL(url);
    filenameDialog = null;
    filenameInput = '';
  }

  function copyShareLink() {
    const state = $convertState;
    if (!state.editorContent.trim()) return;

    const encoded = encodeConvertShare(state.presetId, state.editorContent);
    const url = `${location.origin}${location.pathname}#t=convert&s=${encoded}`;

    navigator.clipboard.writeText(url).then(() => {
      if (copyTimer) clearTimeout(copyTimer);
      copyFeedback = 'copied';
      copyTimer = setTimeout(() => (copyFeedback = ''), 2000);
      analytics.shareCopied();
    });
  }

  function loadExample(exampleId: string) {
    fetch(`/examples/convert/${exampleId}.jsonl`)
      .then((r) => r.text())
      .then((text) => {
        editorRef?.setValue(text);
        handleEditorChange(text);
        analytics.exampleLoaded(exampleId);
      })
      .catch(() => {});
  }

  // ── Drag-and-drop onto the Convert editor ─────────────────────────────────
  // The editor placeholder promises "drop a JSONL file". JSONL/JSON files that
  // are already datasets import as-is; everything else opens the import panel
  // pre-loaded so it goes through the chunk + template pipeline.

  function isFileDrag(e: DragEvent): boolean {
    return Array.from(e.dataTransfer?.types ?? []).includes('Files');
  }

  function handleBodyDragOver(e: DragEvent) {
    if (!isFileDrag(e)) return;
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
    isDraggingFile = true;
  }

  function handleBodyDragLeave(e: DragEvent) {
    if (!(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node)) isDraggingFile = false;
  }

  async function handleBodyDrop(e: DragEvent) {
    if (!isFileDrag(e)) return;
    e.preventDefault();
    isDraggingFile = false;
    const files = Array.from(e.dataTransfer?.files ?? []);
    if (!files.length) return;
    const rest: File[] = [];
    for (const file of files) {
      const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
      if (ext === 'jsonl' || ext === 'json') {
        const text = await file.text();
        const asIs = datasetJsonlFromFile(file.name, text);
        // No rawSource — a preset switch must never re-chunk real training data.
        if (asIs) { addToDataset(file.name, asIs); continue; }
      }
      rest.push(file);
    }
    if (rest.length) {
      pendingImportFiles = rest;
      showImportPanel = true;
    }
  }

  function handleKeydown(e: KeyboardEvent) {
    const mod = isMac() ? e.metaKey : e.ctrlKey;
    if (mod && e.key === 'Enter') {
      e.preventDefault();
      handleExactTokens();
    }
    if (mod && e.shiftKey && e.key === 'C') {
      e.preventDefault();
      copyShareLink();
    }
  }

  $effect(() => {
    const action = $shellState.pendingAction;
    if (!action) return;
    clearPaletteAction();
    if (action.type === 'load-example' && action.payload) {
      loadExample(action.payload);
    } else if (action.type === 'exact-tokens') {
      handleExactTokens();
    } else if (action.type === 'copy-share') {
      copyShareLink();
    } else if (action.type === 'switch-preset' && action.payload) {
      handlePresetChange(action.payload);
    }
  });

  onMount(() => {
    const payload = decodeShareFragment(location.hash);
    if (payload?.tab === 'convert') {
      const content = payload.lines.join('\n');
      convertState.update((s) => ({ ...s, presetId: payload.presetId }));
      analytics.shareOpenedFromUrl();
      setTimeout(() => {
        editorRef?.setValue(content);
        handleEditorChange(content);
      }, 50);
      return;
    }
    // Rehydrate editor from persisted convertState. editorRef may not be
    // bound yet, so wait a tick.
    const persisted = $convertState.editorDisplayOverride ?? $convertState.editorContent;
    if (persisted) {
      queueMicrotask(() => {
        if (editorRef) {
          suppressNextChange = true;
          editorRef.setValue(persisted);
          handleEditorChange($convertState.editorContent);
        }
      });
    }
  });

  $effect(() => {
    if ($shellState.pendingConvertSource && editorRef) {
      const source = consumePendingConvertSource();
      if (source) {
        suppressNextChange = true;
        editorRef.setValue(source);
        handleEditorChange(source);
      }
    }
  });

  onDestroy(() => {
    if (validateTimer) clearTimeout(validateTimer);
    if (copyTimer) clearTimeout(copyTimer);
    tokenizeWorker?.terminate();
  });
</script>

<svelte:window onkeydown={handleKeydown} />

<ConvertToolbar
  oncopy={copyExport}
  ondownload={downloadExport}
  ondownloadzip={downloadZip}
  onopeneditor={openCurrentInEditor}
  datasetFileCount={$convertState.datasetFiles.length}
  onpresetchange={handlePresetChange}
  onformatchange={handleFormatChange}
  copyFeedback={copyFeedback}
  onimporttoggle={() => (showImportPanel = !showImportPanel)}
  onhfpush={() => convertHfDialogOpen.set(true)}
  onstatstoggle={() => convertStatsOpen.update(v => !v)}
  statsOpen={statsOpen}
  showTranslate={$appSettings.translateContent && $convertState.editorContent.trim().length > 0}
  translating={translating}
  translateProgress={translateProgress}
  ontranslate={translateEditorContent}
/>

{#if translateError}
  <div class="translate-error" role="alert">{$tr('cv.translateFailed')} {translateError}</div>
{/if}

<ConvertJsonlPrep />

{#if showImportPanel}
  <ConvertImportPanel
    exportFormat={$convertState.exportFormat}
    existingNames={$convertState.datasetFiles.map(f => f.name)}
    initialFiles={pendingImportFiles}
    ongenerate={(results) => { for (const r of results) addToDataset(r.filename, r.jsonl, r.rawSource, r.template, r.systemPrompt, r.chunkSize, r.prompts, r.promptMode, r.promptSeed); showImportPanel = false; pendingImportFiles = null; }}
    onclose={() => { showImportPanel = false; pendingImportFiles = null; }}
  />
{/if}

{#if isSampled()}
  <div class="sample-banner">
    <span class="sample-info">{$tr('cv.sampledPrefix')} {SAMPLE_HEAD} {$tr('cv.sampledMid')} {SAMPLE_TAIL} {$tr('cv.sampledOf')} {$convertState.datasetFiles.find(f => f.id === selectedDatasetFileId)?.lineCount ?? 0} {$tr('cv.sampledRecords')}</span>
    <button class="sample-btn" onclick={clearSample}>{$tr('cv.showAll')}</button>
    <button class="sample-btn" onclick={editFullInEditor}>{$tr('cv.editFull')}</button>
  </div>
{/if}

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
  class="convert-body"
  class:drop-target={isDraggingFile}
  ondragover={handleBodyDragOver}
  ondragleave={handleBodyDragLeave}
  ondrop={handleBodyDrop}
>
  <div class="editor-area" class:hidden={statsOpen || viewerOpen}>
    <EditorIsland
      bind:this={editorRef}
      mode="jsonl"
      placeholder=""
      ariaLabel={`JSONL ${$tr('cv.datasetViewerReadonly')}`}
      editable={false}
      onchange={handleEditorChange}
    />
    {#if !$convertState.editorContent.trim() && $convertState.datasetFiles.length === 0}
      <!-- Zero state: quiet guidance instead of a black void. pointer-events
           pass through around the card so file drops still hit the editor. -->
      <div class="empty-state" aria-hidden="false">
        <div class="empty-card">
          <DataIcon name="table" large />
          <p class="empty-title">{$tr('cv.noDataset').replace(/^\/\/\s*/, '')}</p>
          <p class="empty-hint">{$tr('cv.dropHint')} <button class="inline-import" onclick={() => (showImportPanel = true)}>{$tr('cv.importAction')}</button>{$tr('cv.dropHintTail')} ({isMac() ? '⌥3' : 'Alt+3'})</p>
          <div class="empty-examples">
            <span class="empty-label">{$tr('cv.tryExample')}</span>
            <button class="empty-example-btn" onclick={() => loadExample('chat-support')}>{$tr('cv.exChatSupport')}</button>
            <button class="empty-example-btn" onclick={() => loadExample('classifier')}>{$tr('cv.exClassifier')}</button>
            <button class="empty-example-btn" onclick={() => loadExample('code-review')}>{$tr('cv.exCodeReview')}</button>
          </div>
          <p class="empty-kbd"><kbd>{isMac() ? '⌘K' : 'Ctrl+K'}</kbd> {$tr('cv.commandPalette')} · <kbd>{isMac() ? '⌘1–5' : 'Ctrl+1–5'}</kbd> {$tr('cv.switchTabs')}</p>
        </div>
      </div>
    {/if}
  </div>
  {#if statsOpen}
    <ConvertStatsPanel />
  {:else if viewerOpen}
    <ConversationViewer />
  {/if}
  {#if $convertState.datasetFiles.length > 0 && !statsOpen}
    <ConvertDatasetPanel
      selectedId={selectedDatasetFileId}
      globalFormat={$convertState.exportFormat}
      onselect={selectDatasetFile}
      onremove={removeFileFromDataset}
      onclear={clearDataset}
      oncombine={combineDataset}
      onreorder={reorderDatasetFiles}
      onbulkremove={bulkRemoveFiles}
      onbulkcombine={bulkCombineFiles}
      onformatchange={(id, fmt) => {
        convertState.update(s => ({
          ...s,
          datasetFiles: s.datasetFiles.map(f => f.id === id ? { ...f, formatOverride: fmt } : f),
        }));
      }}
    />
  {/if}
</div>

<ConvertProblemsPanel
  onjumpline={(line) => editorRef?.jumpToLine(line)}
  content={$convertState.editorContent}
  onfix={(newContent) => { editorRef?.setValue(newContent); handleEditorChange(newContent); }}
  onopenateditor={openProblemInEditor}
/>
<ChunkTrustStrip />


{#if pendingFormat}
  <div class="format-switch-overlay" role="dialog" aria-modal="true" aria-label={$tr('cv.switchFormatAria')}>
    <div class="format-switch-box">
      <p class="switch-title">{$tr('cv.switchFormatTitle')} <span class="switch-fmt">{pendingFormat.toUpperCase()}</span>?</p>
      <p class="switch-sub">{$tr('cv.switchFormatBody')}</p>
      <div class="switch-actions">
        <button class="switch-btn switch-clear" onclick={confirmClearAndSwitch}>{$tr('cv.clearAndSwitch')}</button>
        <button class="switch-btn switch-cancel" onclick={() => (pendingFormat = null)}>{$tr('cv.cancel')}</button>
      </div>
    </div>
  </div>
{/if}

{#if confirmingClearDataset}
  <div class="format-switch-overlay" role="dialog" aria-modal="true" aria-label={$tr('cv.clearDatasetAria')}>
    <div class="format-switch-box">
      <p class="switch-title">{$tr('cv.clearAllFilesTitle')} <span class="switch-fmt">{$convertState.datasetFiles.length}</span> {$convertState.datasetFiles.length === 1 ? $tr('cv.file') : $tr('cv.files')}?</p>
      <p class="switch-sub">{$tr('cv.clearDatasetBody')}</p>
      <div class="switch-actions">
        <button class="switch-btn switch-clear" onclick={confirmClearDataset}>{$tr('cv.clearAll')}</button>
        <button class="switch-btn switch-cancel" onclick={() => (confirmingClearDataset = false)}>{$tr('cv.cancel')}</button>
      </div>
    </div>
  </div>
{/if}

{#if pendingRemoveFileId}
  <div class="format-switch-overlay" role="dialog" aria-modal="true" aria-label={$tr('cv.removeFileAria')}>
    <div class="format-switch-box">
      <p class="switch-title">{$tr('cv.removeFileTitle')} <span class="switch-fmt">{pendingRemoveFileName}</span>?</p>
      <p class="switch-sub">{$tr('cv.removeFileBody')}</p>
      <div class="switch-actions">
        <button class="switch-btn switch-clear" onclick={confirmRemoveFile}>{$tr('cv.remove')}</button>
        <button class="switch-btn switch-cancel" onclick={() => (pendingRemoveFileId = null)}>{$tr('cv.cancel')}</button>
      </div>
    </div>
  </div>
{/if}

{#if pendingPreset}
  <div class="format-switch-overlay" role="dialog" aria-modal="true" aria-labelledby="preset-switch-title">
    <div class="format-switch-box">
      <p class="switch-title" id="preset-switch-title">{$tr('cv.regenerateTitle')} <span class="switch-fmt">{getPreset(pendingPreset).name}</span>?</p>
      <p class="switch-sub">
        {$tr('cv.switchModelPrefix')} <strong>{$tr('cv.switchModelStrong')}</strong> {$tr('cv.switchModelSuffix')}
        {#if pendingPresetErrorDelta > 0}
          {$tr('cv.newPresetMoreErrorsPrefix')} <strong>{pendingPresetErrorDelta}</strong> {$tr('cv.additionalValidationError')}{pendingPresetErrorDelta === 1 ? '' : 's'}.
        {:else if pendingPresetErrorDelta < 0}
          {$tr('cv.newPresetFewerErrorsPrefix')} <strong>{-pendingPresetErrorDelta}</strong> {$tr('cv.existingValidationError')}{pendingPresetErrorDelta === -1 ? '' : 's'}.
        {/if}
        {$tr('cv.switchModelRevertPrefix')} <em>{$tr('cv.cancel')}</em> {$tr('cv.switchModelRevertSuffix')}
      </p>
      <div class="switch-actions">
        <button class="switch-btn switch-clear" onclick={confirmPresetSwitch}>{$tr('cv.yesRegenerate')}</button>
        <button class="switch-btn switch-cancel" onclick={cancelPresetSwitch}>{$tr('cv.cancel')}</button>
      </div>
    </div>
  </div>
{/if}

{#if filenameDialog}
  <div class="format-switch-overlay" role="dialog" aria-modal="true" aria-label={$tr('cv.saveFileAria')}>
    <div class="format-switch-box">
      <p class="switch-title">{$tr('cv.saveFilePrefix')} <span class="switch-fmt">{filenameDialog.type === 'zip' ? 'zip' : 'combined'}</span> {$tr('cv.saveFileSuffix')}</p>
      <p class="switch-sub">{$tr('cv.enterFilename')}</p>
      <input
        class="filename-input"
        type="text"
        bind:value={filenameInput}
        onkeydown={(e) => { if (e.key === 'Enter') confirmFilenameDownload(); if (e.key === 'Escape') filenameDialog = null; }}
        spellcheck="false"
        autocomplete="off"
      />
      <p class="filename-preview">{(filenameInput.trim() || 'dataset') + '.' + filenameDialog.ext}</p>
      <div class="switch-actions">
        <button class="switch-btn switch-ok" onclick={confirmFilenameDownload}>{$tr('cv.download')} ↓</button>
        <button class="switch-btn switch-cancel" onclick={() => { filenameDialog = null; filenameInput = ''; }}>{$tr('cv.cancel')}</button>
      </div>
    </div>
  </div>
{/if}

{#if copyFeedback}
  <div class="copy-toast" role="status" aria-live="polite">✓ {$tr('cv.copied')}</div>
{/if}

{#if showHfDialog}
  <HfHubPushDialog
    content={getActiveContent()}
    defaultFileName={`dataset.${$convertState.exportFormat === 'parquet' ? 'parquet' : $convertState.exportFormat === 'alpaca' || $convertState.exportFormat === 'sharegpt' ? 'jsonl' : $convertState.exportFormat}`}
    onclose={() => convertHfDialogOpen.set(false)}
  />
{/if}

{#if $pushFinetuneProvider !== 'none'}
  <PushFinetuneDialog
    content={getActiveContent()}
    onclose={() => pushFinetuneProvider.set('none')}
  />
{/if}

{#if $magpieDialogOpen}
  <MagpieGenerateDialog
    onclose={() => magpieDialogOpen.set(false)}
    onappend={(jsonl) => {
      const current = $convertState.editorContent ?? '';
      const next = current.trim() ? current.trimEnd() + '\n' + jsonl : jsonl;
      convertState.update(s => ({ ...s, editorContent: next }));
    }}
  />
{/if}

<style>
  .convert-body {
    flex: 1;
    display: flex;
    overflow: hidden;
    min-height: 0;
  }

  .convert-body.drop-target {
    outline: 2px dashed var(--accent);
    outline-offset: -2px;
  }

  .translate-error {
    background: color-mix(in srgb, var(--err) 12%, transparent);
    border-bottom: 1px solid color-mix(in srgb, var(--err) 35%, transparent);
    color: var(--ink);
    font-size: 12px;
    padding: 6px 16px;
    flex-shrink: 0;
  }

  .editor-area {
    flex: 1;
    overflow: hidden;
    min-height: 0;
    position: relative;
  }

  /* Zero state — centered, non-interactive backdrop; card takes clicks */
  .empty-state {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    pointer-events: none;
    padding: 24px;
  }
  .empty-card {
    pointer-events: auto;
    border: 1px dashed var(--border);
    border-radius: 6px;
    padding: 22px 30px;
    display: flex;
    flex-direction: column;
    gap: 10px;
    max-width: 480px;
    text-align: center;
    background: color-mix(in srgb, var(--surface) 60%, transparent);
  }
  .empty-title {
    margin: 0;
    font-size: 13px;
    font-style: italic;
    color: var(--muted);
  }
  .empty-hint {
    margin: 0;
    font-size: 12px;
    color: var(--ink-dim);
    line-height: 1.6;
  }
  .empty-hint strong { color: var(--accent); }
  .empty-examples {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    flex-wrap: wrap;
  }
  .empty-label { font-size: 11px; color: var(--muted); }
  .empty-example-btn {
    background: none;
    border: 1px solid color-mix(in srgb, var(--accent) 40%, transparent);
    border-radius: 3px;
    padding: 3px 10px;
    cursor: pointer;
    font-family: inherit;
    font-size: 11px;
    color: var(--accent);
  }
  .empty-example-btn:hover { background: color-mix(in srgb, var(--accent) 10%, transparent); border-color: var(--accent); }
  .empty-kbd { margin: 0; font-size: 11px; color: var(--muted); }
  .empty-kbd kbd {
    font-family: inherit;
    font-size: 10px;
    border: 1px solid var(--border);
    border-radius: 3px;
    padding: 1px 5px;
    color: var(--ink-dim);
    background: var(--surface);
  }

  .editor-area.hidden {
    display: none;
  }

  .sample-banner {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 4px 12px;
    background: color-mix(in srgb, var(--warn) 8%, var(--surface));
    border-bottom: 1px solid color-mix(in srgb, var(--warn) 25%, transparent);
    flex-shrink: 0;
  }

  .sample-info {
    font-size: 11px;
    color: var(--warn);
    flex: 1;
  }

  .sample-btn {
    background: none;
    border: 1px solid color-mix(in srgb, var(--warn) 40%, transparent);
    border-radius: 2px;
    cursor: pointer;
    font-family: inherit;
    font-size: 11px;
    padding: 2px 8px;
    color: var(--warn);
  }

  .sample-btn:hover {
    background: color-mix(in srgb, var(--warn) 12%, transparent);
  }

  .format-switch-overlay {
    position: fixed;
    inset: 0;
    background: rgba(0, 0, 0, 0.5);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 100;
  }

  .format-switch-box {
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 4px;
    padding: 20px 24px;
    min-width: 280px;
    max-width: 460px;
    width: calc(100vw - 32px);
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .switch-title {
    font-size: 13px;
    color: var(--ink);
    margin: 0;
    line-height: 1.4;
    word-break: normal;
    overflow-wrap: anywhere;
  }

  .switch-fmt {
    color: var(--accent);
  }

  .switch-sub {
    font-size: 12px;
    color: var(--ink-dim);
    margin: 0;
    line-height: 1.5;
    word-break: normal;
    overflow-wrap: anywhere;
    white-space: normal;
  }

  .switch-actions {
    display: flex;
    gap: 6px;
    margin-top: 4px;
  }

  .switch-btn {
    background: none;
    border: 1px solid var(--border);
    border-radius: 2px;
    cursor: pointer;
    font-family: inherit;
    font-size: 12px;
    padding: 4px 10px;
    color: var(--ink-dim);
  }

  .switch-clear { color: var(--err); border-color: var(--err); }
  .switch-clear:hover { background: color-mix(in srgb, var(--err) 10%, transparent); }

  .switch-cancel:hover { background: var(--border); color: var(--ink); }

  .switch-ok { color: var(--accent); border-color: var(--accent); }
  .switch-ok:hover { background: color-mix(in srgb, var(--accent) 12%, transparent); }

  .filename-input {
    background: var(--bg);
    border: 1px solid var(--border);
    border-radius: 2px;
    color: var(--ink);
    font-family: inherit;
    font-size: 12px;
    padding: 5px 8px;
    width: 100%;
    box-sizing: border-box;
    outline: none;
  }
  .filename-input:focus { border-color: var(--accent); }

  .filename-preview {
    font-size: 11px;
    color: var(--ink-dim);
    margin: 0;
    font-family: 'IBM Plex Mono', monospace;
  }

  .copy-toast {
    position: fixed;
    bottom: 40px;
    right: 16px;
    background: var(--surface);
    border: 1px solid var(--ok);
    border-radius: 3px;
    padding: 4px 10px;
    font-size: 12px;
    color: var(--ok);
    z-index: 50;
    pointer-events: none;
  }
</style>
