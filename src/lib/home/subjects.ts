// The numbered subject index for the editorial home page: each subject groups real workspaces and tools.
import { TOOL_META } from '../toolkit/meta.generated';

export interface Item { label: string; tab: string; tool?: string; note?: string }
export interface Subject { n: string; name: string; blurb: string; art: string; items: Item[] }

const nameOf = (id: string) => TOOL_META.find(t => t.id === id)?.name ?? id;
const tool = (id: string, label?: string): Item => ({ label: label ?? nameOf(id), tab: 'tools', tool: id });

export const SUBJECTS: Subject[] = [
  { n: '01', name: 'Data & AI', art: 'ai', blurb: 'Prepare datasets for fine-tuning and RAG: convert, chunk, edit, validate, and count tokens and cost.',
    items: [{ label: 'Convert', tab: 'convert', note: '⌥1' }, { label: 'Chunk', tab: 'chunk', note: '⌥2' }, { label: 'Data Editor', tab: 'editor', note: '⌥3' }, tool('token-estimator'), tool('json-validator')] },
  { n: '02', name: 'Image Editor', art: 'physics', blurb: 'A full photo editor with layers, masks, adjustments and filters — plus converters and privacy tools for images.',
    items: [{ label: 'Open the Image Editor', tab: 'photo', note: '⌘2' }, tool('image-converter'), tool('background-remover'), tool('image-metadata')] },
  { n: '03', name: 'Notepad & Text', art: 'data', blurb: 'A tabbed code and text editor, and the small text tools you reach for every day.',
    items: [{ label: 'Open Notepad', tab: 'notepad', note: '⌘3' }, tool('word-counter'), tool('case-converter'), tool('text-diff')] },
  { n: '04', name: 'Documents & Files', art: 'everyday', blurb: 'Merge, split, read and convert PDFs; pack archives; check and compare files.',
    items: [tool('pdf-merge'), tool('pdf-text'), tool('archive-tool'), tool('file-hash')] },
  { n: '05', name: 'Developer', art: 'biology', blurb: 'Format, query, diff and generate: JSON, regex, tokens, hashes, cron and more.',
    items: [tool('json-formatter'), tool('regex-tester'), tool('jwt-tool'), tool('cron-helper')] },
  { n: '06', name: 'Chemistry Lab', art: 'chemistry', blurb: 'Draw molecules, explore the periodic table, balance equations and step through reaction mechanisms.',
    items: [tool('periodic-table'), tool('molecule-studio'), tool('mechanism-animator'), tool('stoichiometry-tools')] },
  { n: '07', name: 'Math Lab', art: 'mathematics', blurb: 'Graph functions, solve equations, work with vectors and explore statistics.',
    items: [tool('scientific-calculator'), tool('math-lab'), tool('geometry-calculators'), tool('statistics-calculator')] },
  { n: '08', name: 'Physics Lab', art: 'physics', blurb: 'Explore motion, waves, springs and fields through interactive simulations.',
    items: [tool('pendulum-lab'), tool('spring-lab'), tool('wave-lab'), tool('em-lab')] },
  { n: '09', name: 'Everyday', art: 'units', blurb: 'Units, money, dates, passwords and QR codes — the practical tools for everyday life.',
    items: [tool('convert-length-area-volume'), tool('loan-calculator'), tool('qr-generator'), tool('password-generator')] },
];

export const QUICK: { label: string; sub: string; tab: string; tool?: string }[] = [
  { label: 'Convert a dataset', sub: 'Data & AI', tab: 'convert' },
  { label: 'Image Editor', sub: 'Images', tab: 'photo' },
  { label: 'Notepad', sub: 'Text', tab: 'notepad' },
  { label: 'Token Estimator', sub: 'Data & AI', tab: 'tools', tool: 'token-estimator' },
  { label: 'Scientific Calculator', sub: 'Maths & Physics', tab: 'tools', tool: 'scientific-calculator' },
  { label: 'Periodic Table', sub: 'Chemistry Lab', tab: 'tools', tool: 'periodic-table' },
];

export const WORKSPACES = [
  { n: '01', name: 'Data', key: '⌘1', tab: 'convert', blurb: 'Convert, Chunk and Data Editor — everything for preparing a dataset.', subs: ['Convert', 'Chunk', 'Data Editor'] },
  { n: '02', name: 'Image Editor', key: '⌘2', tab: 'photo', blurb: 'Layers, masks, 16 adjustments, filters and brushes. Opens PSD, PNG, JPEG, WebP.', subs: ['Layers', 'Masks', 'Filters'] },
  { n: '03', name: 'Notepad', key: '⌘3', tab: 'notepad', blurb: 'A tabbed text and code editor with syntax colour, find & replace and macros.', subs: ['Tabs', 'Macros', 'Split view'] },
  { n: '04', name: 'Tools', key: '⌘4', tab: 'tools', blurb: `${TOOL_META.length} focused tools in 17 sections, from PDFs to physics labs.`, subs: ['Search', 'Pin', 'Recent'] },
];
