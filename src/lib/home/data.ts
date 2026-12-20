// Figures and indexes shared by the home-page designs, computed at build time from the real registries.
import { TOOL_META } from '../toolkit/meta.generated';
import { SECTIONS } from '../toolkit/sections';
import { CATEGORY_LABELS, type ToolCategory } from '../toolkit/types';
import { CATALOG } from '../physics/catalog.generated';

export const toolCount = TOOL_META.length;
export const simCount = Object.values(CATALOG).reduce((n, list) => n + list.length, 0);
export const providerCount = 14;
export const sections = (Object.keys(SECTIONS) as ToolCategory[])
  .map(id => ({ id, label: CATEGORY_LABELS[id], ...SECTIONS[id], count: TOOL_META.filter(t => t.category === id).length }))
  .filter(s => s.count > 0)
  .sort((a, b) => b.count - a.count);
export const sectionCount = sections.length;
/** Compact search index: id, name, section label, section accent, description, keywords. */
export const searchIndex = TOOL_META.map(t => ({ id: t.id, n: t.name, s: CATEGORY_LABELS[t.category], a: SECTIONS[t.category].accent, d: t.description, k: (t.keywords ?? []).join(' ') }));
export const TABS = [
  { id: 'convert', key: '1', name: 'Convert', line: 'Turn CSV, JSON, PDF, DOCX and spreadsheets into fine-tuning JSONL for 14 providers.' },
  { id: 'chunk', key: '2', name: 'Chunk', line: 'Split documents into embedding-ready chunks with overlap you can see and edit.' },
  { id: 'editor', key: '3', name: 'Data Editor', line: 'Edit JSONL, JSON and CSV datasets line by line with validation, repair and token counts.' },
  { id: 'photo', key: '2', name: 'Image Editor', line: 'A full photo editor with layers, masks, adjustments, filters and 70+ tools, running on your device.' },
  { id: 'word', key: '3', name: 'Word Editor', line: 'A word processor for documents: styles, tables, images and DOCX files, running on your device.' },
  { id: 'sheet', key: '4', name: 'Sheet Editor', line: 'A spreadsheet with 70+ formulas, formats, and Excel, ODS and CSV files, running on your device.' },
  { id: 'video', key: '5', name: 'Downloader', line: 'Paste a link from YouTube, TikTok, Instagram and more and save it as MP4, MKV, MOV or GIF video, or MP3, FLAC, WAV and other audio, at the quality you pick. Direct files are saved as they are.' },
  { id: 'notepad', key: '6', name: 'Notepad', line: 'A tabbed code and text editor with syntax colouring, find and replace, macros and more, running on your device.' },
  { id: 'tools', key: '7', name: 'Tools', line: `${TOOL_META.length} focused tools, from token pricing to PDF editing, physics and chemistry labs.` },
] as const;
export const PROVIDERS = ['OpenAI', 'Anthropic', 'Google', 'Meta', 'Mistral', 'xAI', 'DeepSeek', 'Cohere', 'Microsoft', 'Alibaba', 'IBM', 'BigCode', 'TII', '01.AI'];
export const FAQ = [
  ['Is it free?', 'Yes — no signup, no account and no usage limits.'],
  ['Does my data leave the browser?', 'No. Every file is processed on your device. The only network call is an optional Hugging Face upload with your own token.'],
  ['Which formats does it read?', 'TXT, Markdown, JSON, JSONL, CSV, TSV, Parquet, DOCX, PDF, XLSX and images (with on-device OCR).'],
  ['Does it work offline?', 'Yes. Install it as an app and the tools keep working without a connection.'],
];
