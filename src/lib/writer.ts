import { ribbonOverflow } from './writer-ribbon';
import {
  ColumnBreak, CharScale, Enclose, Phonetic, MoreEditing, installMoreStyles, moveBlock, toggleUnicodeAt, spikeCut, spikeInsert, spike,
  selectSimilar, selectObject, goToField, unlinkField, lockField, editFieldCode, fieldCodeOf,
} from './writer-more';
import { Link2 as Link2Icon } from 'lucide';
import { Shrink, Move3d, BringToFront as BringToFrontW, SendToBack as SendToBackW, Layers as LayersW, Group as GroupW } from 'lucide';
import {
  ArrowUp as UpW, ArrowDown as DownW, Columns3 as Cols3W, Hash as HashW, Unlink as UnlinkW, ChevronLeft as PrevW, ChevronRight as NextW,
  Code as CodeW, SquareCode as EditCodeW, Circle as CircleW, MoveHorizontal as ScaleW, ScanText as SimilarW,
} from 'lucide';
import {
  ArrangeAttrs, installArrangeStyles, listObjects, selectAt, setHidden, shiftZ, bringToFront, sendToBack, positionObject, alignObject,
  rotateObject, flipObject, groupPictures, fitToOnePage, cleanGrid, cleanVAlign, cleanFontScale, GRIDS, VALIGNS,
} from './writer-arrange';
import { Panes, fitSideWidth, clearSideWidth, installViewStyles, zoomForPages, toggleFullscreen, READ_WIDTHS, cleanReadWidth, cleanReadLayout, READ_LAYOUTS, type ReadWidth } from './writer-views';
import { DOMSerializer } from '@tiptap/pm/model';
import { Files as FilesW, SquareSplitHorizontal as SplitW, ArrowLeftRight as SwapW, Maximize as MaxW, Link2 as SyncW } from 'lucide';
import { effective, isLinked, setLinked, writeText, cleanOffset, type HFKind } from './writer-headers';
import { designCss, loadDefaults, resetDefaults, saveDefaults, SPACINGS, THEMES, BODY_FONTS, cleanBodyFont, cleanBodySize, cleanLine, cleanAfter } from './writer-design';
import { insertCaption, TocLevel, setTocLevel, noteCss, NOTE_FORMATS, cleanNoteFormat, cleanStart, CAPTION_LABELS, formatNumber } from './writer-refs-more';
import { modelSnapshot, modelExt, ANGLES, type ModelAngle } from './writer-model';
import { loadPens, savePens, addPen, removePen, PEN_BASES, type Pen } from './writer-pens';
import { SheetCells, calculateTable, buildTable } from './writer-sheet';
import { DOMParser as PmDOMParser } from '@tiptap/pm/model';
import { compareDocs } from './writer-compare';
import { lookup as thesaurusLookup, THESAURUS_HOST } from './writer-thesaurus';
import { CHARTS, DIAGRAMS, PALETTES, addStage, applyGraphic, currentGraphic, kindOf, resetGraphic } from './writer-graphic-tools';
import { lockedText, toggleLock } from './writer-lock';
import { Lock, LockOpen } from 'lucide';
import { personalize } from './writer-personal';
import { PanelTopOpen, CircleDot, ListVideo } from 'lucide';
import {
  NoteReference,
  documentNotes,
  Reference,
  ReferenceList,
  insertList,
  refreshLists,
  citation,
  type Kind,
} from './writer-references';
import { BookmarkPlus, Scale, RefreshCw, ListX } from 'lucide';
import { selectTablePart, applyFormat, readFormat, mergeClipboardHTML, textStatistics } from './writer-editing';
import { readPreferences, writePreferences, type Preferences } from './writer-preferences';
import { PageInk, pageDrawing, inkPictures } from './writer-page-ink';
import { insertCanvas } from './writer-ink';
import { Accessibility, Languages, RectangleVertical, ScanLine, MousePointer2, Lasso, Play, PencilLine } from 'lucide';
import { createRuler } from './writer-ruler';
import { DocumentTabs, joinSections, type Sections } from './writer-tabs';
import { Ellipsis, PanelsTopLeft } from 'lucide';
import {
  Typography,
  BlockFormat,
  formatCommands,
  formatDialog,
  moveSection,
  sortParagraphs,
  textTable,
} from './writer-format';
import {
  ArrowDownAZ,
  ArrowUpAZ,
  LetterText as CaptionText,
  ChevronsUp,
  ChevronsDown,
  Heading1,
  Heading2,
  Heading3,
  TableProperties,
  FileSpreadsheet,
  WrapText,
  SquareArrowOutUpRight,
} from 'lucide';
import {
  AArrowDown,
  AArrowUp,
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowUp,
  Baseline,
  Bold,
  BookOpen,
  Braces,
  Calendar,
  CaseSensitive,
  ChartColumn,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Circle,
  Clipboard,
  Clock,
  Code,
  Columns2,
  Copy,
  Download,
  Eye,
  File,
  FileDiff,
  FileDigit,
  FilePenLine,
  FilePlus,
  Focus,
  FolderOpen,
  Grid2x2,
  Highlighter,
  History,
  House,
  ImagePlus,
  IndentDecrease,
  IndentIncrease,
  Info,
  Italic,
  Keyboard,
  LetterText,
  Link,
  List,
  ListOrdered,
  Mail,
  MessageSquare,
  MessageSquarePlus,
  Mic,
  Minus,
  Omega,
  Paintbrush,
  Palette,
  PanelBottom,
  PanelLeft,
  PanelTop,
  PenTool,
  Pencil,
  Eraser,
  MoveUpRight,
  Pilcrow,
  Plus,
  Printer,
  Quote,
  Redo2,
  RemoveFormatting,
  Replace,
  RotateCcw,
  Ruler,
  Save,
  SaveAll,
  Scissors,
  Search,
  Settings,
  Shapes,
  Sigma,
  SpellCheck,
  SpellCheck2,
  Square,
  Strikethrough,
  Subscript,
  Superscript,
  Table,
  TableCellsMerge,
  TableCellsSplit,
  TableOfContents,
  Text,
  TextQuote,
  TextSelect,
  Trash2,
  Underline,
  Undo2,
  Users,
  X,
  createElement,
} from 'lucide';
import { lineIcons } from './writer-icons';
import { pageView } from './writer-pages';
import { ScriptMark, Revision, tracking, edits, decide, ParagraphLayout, PageBreak } from './writer-marks';
import { dictate, parseRows } from './writer-extras';
import { STANDARD_FIELDS, SALUTATIONS, NAME_FORMATS, FILTER_OPS, LABELS, ENVELOPES, MergeHighlight, addressBlock, autoMatch, defaultAddress, defaultGreeting, envelopesDocument, filterRows, greetingLine, highlightOn, labelsDocument, mergeIssues, mergeToDocument, renderText, ruleToken, setHighlight, sortRows, type AddressOptions, type Condition, type GreetingOptions, type Row, type Standard } from './writer-merge';
import { accessibilityIssues, CommentMark, FocusBlock, comments, matches } from './writer-review';
import { Editor, type JSONContent } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import { TaskList, TaskItem } from '@tiptap/extension-list';
import { TableTools, QUICK_TABLES, quickTable, tableCss, cleanTableStyles, tableStyleName, styleLook, columnWidths, setColumnWidths, findTable, distributeColumns, selectedRect, setRowHeights, setSelectedColumnWidth, setTableAttrs, splitTable, clampNumber, MAX_TABLE_STYLES, type TableStyles, type TableStyle, type QuickTable } from './writer-tables';
import { Bookmark, SignatureLine, TextBox, bookmarkId, cleanKey, cleanProps, coverPage, crossRefTargets, emptyProps, ensureHeadingBookmark, findBookmark, parseParts, plainToHtml, withPart, PROPERTY_KEYS, type CoverStyle, type Part } from './writer-insert';
import { ART_FONTS, CROP_RATIOS, PictureTools, SHAPE_KINDS, WORDART_STYLES, artImage, cleanArt, defaultShape, defaultWordArt, iconSvg, normalAngle, shapeSvg, svgUri, wordArtSvg, type Art, type IconSpec, type ShapeKind, type ShapeSpec, type WordArtSpec } from './writer-shapes';
import { RECOLORS, bake as bakeImage, readPicture, type Bake } from './writer-picture';
import { ListPlus } from 'lucide';
import { ContentControl, CONTROL_KINDS, addRepeat, controlJson, findControl, kindName, removeRepeat, setControlProps, type ControlKind } from './writer-controls';
import { PAPER_NAMES, isPaper, pageSizeCss, paperPx } from './writer-paper';
import { OutlineView, setCollapsed, setShowLevel, showLevel, setFirstLineOnly } from './writer-outline';
import { COMMANDS, STRUCTURES, STRUCTURE_GROUPS, JUSTIFY, linearToLatex, normalText, toLatex, toUnicode } from './writer-equations';
import { openContextMenu, contextItems, type ContextInfo } from './writer-context';
import type { EditorView } from '@tiptap/pm/view';
import { Merge, MapPin, UserRound, Settings2, Tags, RotateCw, FlipHorizontal2, FlipVertical2, Minimize2, Droplets, Image as ImageIcon, Star, Sparkles, LayoutGrid, Maximize2, MoveVertical, MoveHorizontal, Frame, Split, FilePlus2, BookmarkPlus as BookmarkAdd, Link2, SquareDashedBottom, PenLine, FileText, Boxes, Type as TypeIcon, FileInput, ArrowUpToLine, ArrowDownToLine, ListTree, ListRestart, Hash, PanelRight, SquarePlus, ScanSearch, Stamp, Space, Smile, QrCode, ClipboardPaste, FileCode2, Copy as CopyIcon } from 'lucide';
import { ListFormat, NUMBER_FORMATS, BULLETS, SCHEMES, applyScheme, changeListLevel, cleanBullet, listLevel, restartNumbering, setBullet, setNumberFormat, setNumberingValue } from './writer-lists';
import { BUILT_IN, CharacterStyle, ParagraphStyle, cleanName, cleanSheet, cleanStyle, cssFor, describe, detach, styleFromSelection, usage, type StyleDef, type StyleSheet } from './writer-styles';
import { fxDefaults, paintLineNumbers, watermarkImage } from './writer-pagefx';
import { EMOJI, goalLabel, minutesLabel, qrDataUrl, readability } from './writer-writing';
import { htmlToMarkdown, markdownToHtml } from './toolkit/text-core';
import TextAlign from '@tiptap/extension-text-align';
import { TextStyleKit } from '@tiptap/extension-text-style';
import Highlight from '@tiptap/extension-highlight';
import {
  WriterTableView,
  Field,
  Formula,
  TableAppearance,
  fieldDialog,
  listFields,
  equationDialog,
  portableContent,
} from './writer-fields';
import { Picture, graphicDialog, photoDialog } from './writer-graphics';
import { H_ALIGNS, V_ALIGNS, WORDART_TRANSFORMS, cleanLink } from './writer-shapes';
import {
  FileLock2,
  BookTemplate,
  Network,
  Crop,
  SlidersHorizontal,
  SquareCheck,
  TextCursorInput,
  CalendarDays,
  ListFilter,
  AtSign,
  ListChecks,
  RectangleHorizontal,
  PaintBucket,
  Grid3x3,
  Rows3,
  AlignVerticalJustifyCenter,
  AlignVerticalJustifyEnd,
  AlignVerticalJustifyStart,
  FileSearch,
  BookMarked,
  BookOpenText,
  AudioLines,
  StopCircle,
  SquareDashed,
  CopyPlus,
  ClipboardCheck,
} from 'lucide';
import { TableKit } from '@tiptap/extension-table';
import DOMPurify from 'dompurify';

const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const title = el<HTMLInputElement>('title'),
  status = el('state'),
  bar = el('bar'),
  dialog = document.querySelector('dialog')!;

let prefs = readPreferences();
let hostTheme = 'dark';
const region = () => (prefs.region === 'Automatic' ? undefined : prefs.region);
const theme = (mode: string) => {
  hostTheme = mode;
  if (prefs.theme !== 'Follow convertFlow') mode = prefs.theme.toLowerCase();
  document.documentElement.dataset.theme = mode === 'light' ? 'light' : 'dark';
};
theme(new URLSearchParams(location.search).get('theme') || 'dark');
window.addEventListener('message', (e) => {
  if (e.origin === location.origin && e.source === parent && e.data?.type === 'cf-theme') {
    document.documentElement.dataset.accent = e.data.accent || 'amber';
    theme(e.data.theme);
  }
});
const defaultPage = {
  paper: prefs.defaultPaper,
  landscape: false,
  margin: 1,
  bottomMargin: 1,
  leftMargin: 1,
  rightMargin: 1,
  header: '',
  footer: '',
  numbered: false,
  differentFirst: false,
  differentEven: false,
  evenHeader: '',
  evenFooter: '',
  firstHeader: '',
  firstFooter: '',
  pageBorder: false,
  startNumber: 1,
  design: 'Modern',
  theme: 'Office',
  spacing: 'Default',
  grid: 'None',
  vAlign: 'Top',
  noteFoot: '1, 2, 3',
  noteEnd: 'i, ii, iii',
  noteFootStart: 1,
  noteEndStart: 1,
  bodyFont: undefined as string | undefined,
  bodySize: undefined as number | undefined,
  spacingLine: undefined as number | undefined,
  spacingAfter: undefined as number | undefined,
  headerTop: undefined as number | undefined,
  footerBottom: undefined as number | undefined,
  fontScale: 1,
  paperColor: '#ffffff',
  columns: 1,
  pageless: prefs.defaultView === 'Pageless',
  textWidth: 'Medium',
  ...fxDefaults,
  styles: {} as StyleSheet,
  props: emptyProps() as Record<string, string>,
  tableStyles: {} as TableStyles,
  citationStyle: 'Numbered',
  sources: [] as { author: string; title: string; year: string }[],
};
let page = { ...defaultPage };
type Draft = {
  sections?: Sections;
  page?: typeof defaultPage;
  id: string;
  title: string;
  body: JSONContent;
  updated: number;
  revision: number;
};
let id = crypto.randomUUID() as string,
  revision = 0,
  dirty = false,
  timer = 0,
  editor: Editor;
const db = new Promise<IDBDatabase>((resolve, reject) => {
  const req = indexedDB.open('convertflow-writer', 2);
  req.onblocked = () => {
    status.textContent = 'Close other Writer tabs to enable saving';
  };
  req.onupgradeneeded = () => {
    if (!req.result.objectStoreNames.contains('drafts'))
      req.result.createObjectStore('drafts', { keyPath: 'id' }).createIndex('updated', 'updated');
    req.result.createObjectStore('versions', { autoIncrement: true }).createIndex('source', 'source');
  };
  req.onsuccess = () => resolve(req.result);
  req.onerror = () => reject(req.error);
});
let lockTimer = 0;
let queue = Promise.resolve(true);
function save() {
  clearTimeout(timer);
  queue = queue.then(async () => {
    if (!dirty) return true;
    const snapshot = sections.snapshot(editor);
    const draft: Draft = {
      id,
      page,
      title: title.value || 'Untitled document',
      body: snapshot.items[snapshot.current].body,
      sections: snapshot,
      updated: Date.now(),
      revision: revision + 1,
    };
    dirty = false;
    try {
      const tx = (await db).transaction('drafts', 'readwrite'),
        store = tx.objectStore('drafts');
      await new Promise<void>((resolve, reject) => {
        const check = store.get(id);
        check.onsuccess = () => {
          if ((check.result?.revision || 0) !== revision) {
            tx.abort();
            return;
          }
          store.put(draft);
        };
        tx.oncomplete = () => resolve();
        tx.onabort = () => reject(tx.error);
      });
      revision = draft.revision;
      if (!dirty) status.textContent = 'Saved locally';
      return true;
    } catch {
      dirty = true;
      status.textContent = 'Unsaved · download a copy';
      return false;
    }
  });
  return queue;
}
function changed() {
  if (panes.isOpen && panes.kind === 'split') panes.update(editor.getHTML());
  dirty = true;
  status.textContent = 'Saving…';
  clearTimeout(timer);
  if (autosave.checked) timer = window.setTimeout(save, parseFloat(prefs.delay) * 1000 || 500);
  else status.textContent = 'Edited';
}
title.oninput = changed;
window.addEventListener('beforeunload', (e) => {
  if (dirty || status.textContent === 'Saving…') {
    e.preventDefault();
    e.returnValue = true;
  }
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && autosave.checked) void save();
});
function button(parent: HTMLElement, label: string, run: () => unknown, icon?: typeof Bold) {
  const b = document.createElement('button');
  b.title = label;
  b.setAttribute('aria-label', label);
  if (icon) {
    const svg = createElement(icon);
    svg.setAttribute('aria-hidden', 'true');
    b.append(svg);
  } else b.textContent = label;
  b.onmousedown = (e) => e.preventDefault();
  b.onclick = () => {
    popup.remove();
    run();
  };
  parent.append(b);
  return b;
}
const popup = document.createElement('div');
popup.id = 'popup';
function menu(anchor: HTMLElement, items: Record<string, () => unknown>) {
  popup.replaceChildren();
  for (const [label, run] of Object.entries(items)) button(popup, label, run);
  document.body.append(popup);
  const r = (anchor.closest('.overflowed') ? el('ribbonMore') : anchor).getBoundingClientRect();
  popup.style.left = Math.max(0, Math.min(r.left, innerWidth - popup.offsetWidth - 6)) + 'px';
  popup.style.top = r.bottom + 'px';
  popup.style.maxHeight = Math.max(80, innerHeight - r.bottom - 8) + 'px';
  popup.querySelector('button')?.focus();
}
document.addEventListener('pointerdown', (e) => {
  if (!popup.contains(e.target as Node)) popup.remove();
});
function modal(label: string) {
  popup.remove();
  dialog.querySelector('h2')!.textContent = label;
  const content = el('content');
  content.replaceChildren();
  content.className = '';
  dialog.showModal();
  return content;
}
function message(text: string) {
  modal('Writer').textContent = text;
}
const outline = document.querySelector('aside')!;
outline.hidden = true;
function toggleOutline() {
  outline.hidden = !outline.hidden;
}
let sharing: ReturnType<typeof import('./writer-live').openSession> | undefined;
function disconnect() {
  sharing?.stop();
  sharing = undefined;
  el('live').hidden = true;
}
el('live').onclick = disconnect;
window.addEventListener('pagehide', disconnect);
async function collaborate() {
  if (sharing?.isLive()) return disconnect();
  const target = editor;
  const box = modal('Live editing');
  box.textContent = 'Saving your draft…';
  try {
    const { openSession } = await import('./writer-live');
    if (!(await save()) || dirty) throw Error();
    if (!dialog.open || editor !== target || dialog.querySelector('h2')?.textContent !== 'Live editing') return;
    const session = openSession({
      editor,
      box,
      joinCopy(doc) {
        if (dirty || !dialog.open || target !== editor) throw Error();
        sharing = undefined;
        mount(doc, 'Shared document');
        sharing = session;
        return editor;
      },
      status(label) {
        el('live').textContent = label;
        el('live').hidden = !label;
      },
      connected() {
        dialog.close();
        returnToEditor();
      },
    });
    sharing = session;
    dialog.addEventListener(
      'close',
      () => {
        if (!session.isLive()) session.stop();
      },
      { once: true },
    );
  } catch {
    box.textContent = 'Could not prepare the connection. Check local saving and browser support for WebRTC.';
  }
}

const sections = new DocumentTabs();
function refreshTab(edit = true) {
  pageInk.choose('');
  popup.remove();
  search.hidden = true;
  document.querySelector('main')!.scrollTop = 0;
  showNotes();
  sync();
  update();
  renderTabs();
  if (edit && editor.isEditable) changed();
}
function renderTabs() {
  applyHeaderFooter();
  const root = el('sections');
  root.replaceChildren();
  const names = sections.names;
  for (const [index, name] of names.entries()) {
    const entry = document.createElement('div');
    root.append(entry);
    const go = button(entry, name, () => {
      if (index === sections.index) return;
      disconnect();
      sections.activate(editor, index);
      refreshTab(false);
    });
    go.className = 'sheet-name';
    go.setAttribute('aria-current', String(index === sections.index));
    if (index !== sections.index || !editor.isEditable) continue;
    const options = button(
      entry,
      'Tab options',
      () => {
        const actions: Record<string, () => unknown> = {
          Rename: () =>
            textInput(
              'Rename tab',
              (value) => {
                sections.rename(value);
                refreshTab();
              },
              name,
            ),
          Duplicate: () => {
            disconnect();
            sections.create(editor, true);
            refreshTab();
          },
        };
        if (index > 0)
          actions['Move up'] = () => {
            sections.move(-1);
            refreshTab();
          };
        if (index < names.length - 1)
          actions['Move down'] = () => {
            sections.move(1);
            refreshTab();
          };
        if (names.length > 1)
          actions['Delete tab'] = () => {
            if (confirm('Delete this tab and all its contents?')) {
              disconnect();
              sections.remove(editor);
              refreshTab();
            }
          };
        menu(options, actions);
      },
      Ellipsis,
    );
  }
  el('addTab').hidden = !editor.isEditable;
}
el('addTab').onclick = () => {
  disconnect();
  sections.create(editor);
  refreshTab();
};
el('addTab').append(createElement(Plus));
el('closeOutline').append(createElement(X));
el('closeOutline').onclick = toggleOutline;

const focusMode = focusTyping;
el('focus').onclick = focusMode;
function update() {
  paginate();
  if (page.lineNumbers) paintLineNumbers(article, el('body'), true);
  const count = edits(editor).size;
  el('changes').textContent =
    (mode.value === 'Reviewing' ? 'Tracking changes  ' : '') + (count ? count + ' pending' : '');
  const text = editor.getText().trim();
  const wordTotal = text ? text.split(/\s+/u).length : 0;
  const words = goalLabel(wordTotal, wordGoal()),
    chars = text.length + ' characters';
  el('stats').textContent =
    prefs.stats === 'None'
      ? ''
      : prefs.stats === 'Words'
        ? words
        : prefs.stats === 'Characters'
          ? chars
          : words + ' · ' + chars;
  const list = el('outline');
  list.replaceChildren();
  editor.state.doc.descendants((node, pos) => {
    const outlined = node.type.name === 'paragraph' && /^Level [1-9]$/.test(String(node.attrs.blockStyle?.outlineLevel)) ? Number(String(node.attrs.blockStyle.outlineLevel).slice(-1)) : 0;
    if ((node.type.name === 'heading' || outlined) && node.textContent) {
      const b = button(list, node.textContent, () =>
        editor
          .chain()
          .focus()
          .setTextSelection(pos + 1)
          .scrollIntoView()
          .run(),
      );
      b.style.paddingLeft = 8 + ((node.attrs.level || outlined) - 1) * 12 + 'px';
    }
  });
  if (!list.children.length)
    list.append(Object.assign(document.createElement('p'), { textContent: 'Add headings to navigate your document.' }));
}
function clean(html: string) {
  const root = DOMPurify.sanitize(html, {
    RETURN_DOM_FRAGMENT: true,
    USE_PROFILES: { html: true },
    FORBID_TAGS: ['video', 'audio', 'source', 'style', 'iframe', 'object', 'embed', 'link'],
  });
  if (!root) return '';
  root.querySelectorAll('img').forEach((img) => {
    if (!/^data:image\/(png|jpeg|webp|gif);base64,/i.test(img.src) && !(img.hasAttribute('data-shape') && /^data:image\/svg\+xml[;,]/i.test(img.src))) img.remove();
  });
  const div = document.createElement('div');
  div.append(root);
  return div.innerHTML;
}
function mount(
  content: JSONContent | string = '',
  name = 'Document1',
  draft?: Draft,
  layout = draft?.page ?? { ...defaultPage, ...(loadDefaults() as unknown as Partial<typeof defaultPage>) },
  parts = draft?.sections,
) {
  window.speechSynthesis?.cancel();
  disconnect();
  editor?.destroy();
  snippets.length = 0;
  page = {
    ...defaultPage,
    ...layout,
    bottomMargin: layout.bottomMargin ?? layout.margin,
    leftMargin: layout.leftMargin ?? layout.margin,
    rightMargin: layout.rightMargin ?? layout.margin,
  };
  applyPage();
  recipients = allRecipients = [];
  mode.value = 'Editing';
  bar.inert = false;
  title.readOnly = false;
  for (const key of ['quick', 'lookup', 'addNote', 'replace', 'all', 'notes']) el(key).inert = false;
  copiedMarks = undefined;
  resetMerge();
  selectTab('Home');
  search.hidden = true;
  review.hidden = true;
  query.value = '';
  el<HTMLInputElement>('replacement').value = '';
  id = draft?.id || crypto.randomUUID();
  revision = draft?.revision || 0;
  title.value = name;
  editor = new Editor({
    element: el('body'),
    content,
    extensions: [
      PageInk,
      NoteReference,
      Reference,
      ReferenceList,
      lockedText(() => {
        const notice = el('lockedNotice');
        notice.hidden = false;
        clearTimeout(lockTimer);
        lockTimer = window.setTimeout(() => (notice.hidden = true), 3000);
      }),
      Typography,
      BlockFormat,
      ScriptMark,
      Revision,
      tracking(
        () => mode.value === 'Reviewing',
        () => prefs.name,
      ),
      ParagraphLayout,
      PageBreak,
      ColumnBreak,
      CharScale,
      Enclose,
      Phonetic,
      MoreEditing,
      ArrangeAttrs,
      TocLevel,
      SheetCells,
      CommentMark,
      FocusBlock,
      StarterKit.configure({ link: { openOnClick: false } }),
      TaskList,
      TaskItem.configure({ nested: true }),
      ParagraphStyle,
      CharacterStyle,
      ListFormat,
      Bookmark,
      TextBox,
      SignatureLine,
      TextStyleKit,
      Highlight,
      Field,
      Formula,
      TableAppearance,
      TableTools,
      PictureTools,
      OutlineView,
      MergeHighlight,
      ContentControl,
      Picture.configure({ allowBase64: true }),
      TableKit.configure({ table: { View: WriterTableView, resizable: true } }),
      TextAlign.configure({ types: ['heading', 'paragraph'] }),
    ],
    editorProps: {
      attributes: {
        'aria-label': 'Document body',
        spellcheck: String(prefs.spelling),
        lang: prefs.language === 'Automatic' ? navigator.language : prefs.language,
      },
      transformPastedHTML: clean,
      handleDOMEvents: {
        // Shift + right-click still opens the browser's own menu (spelling suggestions, for example).
        contextmenu(view, event) {
          if (event.shiftKey) return false;
          event.preventDefault();
          contextAt(view, event);
          showContext(event.clientX, event.clientY);
          return true;
        },
        keydown(view, event) {
          if (event.key !== 'ContextMenu' && !(event.shiftKey && event.key === 'F10')) return false;
          event.preventDefault();
          const box = view.coordsAtPos(view.state.selection.head);
          showContext(box.left, box.bottom + 4);
          return true;
        },
        click(_view, event) {
          const a = (event.target as HTMLElement).closest?.('a[href^="#bm-"]');
          if (!a) return false;
          event.preventDefault();
          document.getElementById(a.getAttribute('href')!.slice(1))?.scrollIntoView({ block: 'center', behavior: 'smooth' });
          return true;
        },
      },
      handleTextInput(view, from, to, text) {
        const { state } = view,
          at = state.doc.resolve(from);
        if (!at.parent.isTextblock || at.parent.type.spec.code) return false;
        // "@" at the start of a word opens Quick Insert; the "@" stays unless something is chosen.
        if (text === '@' && from === to && (at.parentOffset === 0 || /\s$/.test(at.parent.textBetween(0, at.parentOffset)))) {
          view.dispatch(state.tr.insertText('@', from, to));
          queueMicrotask(() => quickInsert(true));
          return true;
        }
        if (!prefs.replace && from !== to) {
          view.dispatch(state.tr.insertText(text, to, to));
          return true;
        }
        if (prefs.autocorrect && text === '-' && at.nodeBefore?.text?.endsWith('-')) {
          view.dispatch(state.tr.insertText('—', from - 1, to));
          return true;
        }
        if (prefs.capitalize && at.parentOffset === 0 && text.toUpperCase() !== text) {
          view.dispatch(state.tr.insertText(text.toUpperCase(), from, to));
          return true;
        }
        return false;
      },
    },
    onUpdate() {
      changed();
      update();
      showNotes();
      locate(0, false);
    },
    onTransaction() {
      if (editor && !editor.isDestroyed) sync();
    },
  });
  sections.reset(editor, parts);
  applyHeaderFooter();
  rememberDocument();
  renderTabs();
  outline.hidden = sections.names.length === 1;
  const viewport = document.querySelector('main')!;
  viewport.scrollTop = viewport.scrollLeft = 0;
  if (viewport.clientWidth >= 800) zoom(parseInt(prefs.zoom) || 100);
  if (viewport.clientWidth < 800)
    zoom(
      page.pageless
        ? 100
        : Math.floor(((viewport.clientWidth - 44) * 100) / parseFloat(article.style.getPropertyValue('--paper-width'))),
    );
  status.textContent = draft ? 'Saved locally' : 'New document';
  update();
  sync();
  if (content && !draft) changed();
  if (backstage.hidden) editor.commands.focus('start');
}
async function switchTo(
  content: JSONContent | string = '',
  name?: string,
  draft?: Draft,
  layout = draft?.page ?? { ...defaultPage, ...(loadDefaults() as unknown as Partial<typeof defaultPage>) },
  parts = draft?.sections,
) {
  if (!(await save()) || dirty) {
    message('Could not switch safely. Download your changes first or try saving again.');
    return;
  }
  dialog.close();
  showWorkspace(false);
  mount(content, name, draft, layout, parts);
}
const backstage = el('backstage'),
  mode = el<HTMLSelectElement>('mode'),
  autosave = el<HTMLInputElement>('auto');
const rail = el('rail');
function showWorkspace(open: boolean) {
  if (open) pageInk.choose('');
  backstage.hidden = !open;
  document
    .querySelectorAll<HTMLElement>('body > header, body > footer, #work, #search')
    .forEach((node) => (node.inert = open));
}
function returnToEditor() {
  showWorkspace(false);
  editor.commands.focus();
}
async function library(all = false) {
  showWorkspace(true);
  el('blank').focus({ preventScroll: true });
  const content = el('recent');
  el('draftHeading').textContent = all ? 'All drafts' : 'Recent documents';
  el('openRecent').textContent = all ? 'Recent documents →' : 'All drafts →';
  const filter = el<HTMLInputElement>('draftFilter');
  filter.hidden = !all;
  filter.value = '';
  el('draftEmpty').hidden = true;
  el('recent').hidden = false;
  if (all) filter.focus();
  else el('blank').closest('.desk')!.scrollTop = 0;
  const entries = document.createElement('div');
  content.replaceChildren(entries);
  const match = (row: HTMLElement) => row.title.toLowerCase().includes(filter.value.trim().toLowerCase());
  function filterRows() {
    for (const row of Array.from(entries.children) as HTMLElement[]) row.hidden = !match(row);
    const none = !!filter.value && !entries.querySelector('button:not([hidden])');
    el('draftEmpty').hidden = !none;
    content.hidden = none;
  }
  filter.oninput = filterRows;
  const limit = all || prefs.recent === 'All' ? Infinity : Number(prefs.recent);
  if (!limit) {
    entries.textContent = 'Choose All drafts to see documents saved on this device.';
    return;
  }
  try {
    if (!(await save())) {
      entries.textContent = 'Unable to save the current document.';
      return;
    }
    const req = (await db).transaction('drafts').objectStore('drafts').index('updated').openCursor(null, 'prev');
    req.onsuccess = () => {
      if (!entries.isConnected) return;
      const c = req.result;
      if (!c) {
        if (filter.value) filterRows();
        if (!entries.children.length) entries.textContent = 'Documents saved on this device will appear here.';
        return;
      }
      const d: Draft = c.value;
      const row = button(entries, d.title, () => (d.id === id ? returnToEditor() : switchTo(d.body, d.title, d)));
      const date = new Date(d.updated),
        today = new Date();
      today.setHours(0, 0, 0, 0);
      const yesterday = new Date(today);
      yesterday.setDate(today.getDate() - 1);
      const when = date >= today ? 'Today' : date >= yesterday ? 'Yesterday' : date.toLocaleDateString(region());
      row.replaceChildren();
      const icon = document.createElement('span'),
        details = document.createElement('span'),
        time = document.createElement('time');
      icon.textContent = 'W';
      details.append(
        Object.assign(document.createElement('b'), { textContent: d.title }),
        Object.assign(document.createElement('small'), { textContent: 'On this device' }),
      );
      time.textContent = when;
      time.dateTime = date.toISOString();
      time.title = date.toLocaleString(region());
      row.append(icon, details, time);
      if (filter.value) row.hidden = !match(row);
      if (entries.childElementCount < limit) c.continue();
    };
  } catch {
    content.textContent = 'Local storage unavailable';
  }
}
el('blank').onclick = () => switchTo();
el('browse').onclick = () => el('open').click();
const templates: Record<string, string> = {
  'Blank document': '',
  'Project proposal':
    '<h1>Project proposal</h1><p>Prepared by · Date</p><h2>Overview</h2><p>Describe the opportunity and who will benefit.</p><h2>Objectives</h2><ul><li>Define success measures</li></ul><h2>Scope and deliverables</h2><p></p><h2>Timeline and budget</h2><p></p><h2>Next steps</h2><p></p>',
  'Studio handbook':
    '<h1>Studio handbook</h1><p>A guide to our shared workspace</p><h2>Getting started</h2><p>Welcome to the studio. Start with a tour of the space and meet the team.</p><h2>Working together</h2><p>Reserve a desk and leave it ready for the next person.</p>',
  Letter:
    '<h1>Your name</h1><p>Address · Phone · Email</p><p>' +
    new Date().toLocaleDateString(region()) +
    '</p><p>Dear recipient,</p><p>Write your letter here.</p><p>Sincerely,</p><p>Your name</p>',
  Résumé:
    '<h1>Your name</h1><p>City · Email · Phone</p><h2>Profile</h2><p>Professional summary</p><h2>Experience</h2><p><strong>Role · Company</strong></p><p>Describe your results.</p><h2>Education</h2><p>Degree · School</p>',
  Report:
    '<h1>Annual report</h1><p>Prepared by</p><h2>Summary</h2><p></p><h2>Findings</h2><p></p><h2>Recommendations</h2><p></p>',
  'Meeting notes':
    '<h1>Meeting notes</h1><p>Date · Attendees</p><h2>Agenda</h2><p></p><h2>Decisions</h2><p></p><h2>Next steps</h2><p></p>',
};
el('blank').prepend(createElement(Plus));
el('browse').prepend(createElement(FolderOpen));
el('openRecent').onclick = () => library(el('draftFilter').hidden === true);
function openTemplate(name: string) {
  return switchTo(templates[name], templates[name] ? name : 'Document1');
}
for (const [name, description] of [
  ['Blank document', 'Start from scratch'],
  ['Project proposal', 'Plan and present'],
  ['Meeting notes', 'Capture the essentials'],
]) {
  const card = button(el('templates'), name, () => openTemplate(name));
  const paper = document.createElement('span');
  paper.dataset.preview = name;
  paper.setAttribute('aria-hidden', 'true');
  paper.append(...Array.from({ length: 3 }, () => document.createElement('i')));
  card.replaceChildren(
    paper,
    Object.assign(document.createElement('b'), { textContent: name }),
    Object.assign(document.createElement('small'), { textContent: description }),
  );
}
el('browseTemplates').onclick = () => {
  const box = modal('Browse all templates');
  for (const name of Object.keys(templates)) button(box, name, () => openTemplate(name));
  button(box, 'Personal templates', myTemplates);
};
function download(blob: Blob, ext: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = (title.value || 'Document') + '.' + ext;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
function exportHtml() {
  const template = document.createElement('template');
  template.innerHTML = editor.getHTML();
  template.content
    .querySelectorAll('[data-writer-note]')
    .forEach((span) => span.replaceWith(...Array.from(span.childNodes)));
  for (const picture of inkPictures(editor.getJSON())) {
    const img = document.createElement('img');
    img.src = picture.attrs!.src;
    img.alt = picture.attrs!.alt;
    template.content.append(img);
  }
  const notes = documentNotes(editor);
  const noteList = document.createElement('section');
  template.content.querySelectorAll('sup[data-note-kind]').forEach((marker, i) => {
    const note = notes[i];
    if (!note) return;
    marker.textContent = String(note.number) + (note.kind === 'endnote' ? 'e' : '');
    noteList.append(Object.assign(document.createElement('p'), { textContent: marker.textContent + '. ' + note.note }));
  });
  if (notes.length) template.content.append(noteList);
  return template.innerHTML;
}
async function protect() {
  const { seal, passwordDialog } = await import('./writer-package');
  const box = modal('Protect a Writer copy');
  const target = editor;
  passwordDialog(box, true, async (password) => {
    const blob = await seal(
      { title: title.value, body: target.getJSON(), sections: sections.snapshot(target), page },
      password,
    );
    if (dialog.open && target === editor && box.querySelector('input[type=password]')) {
      download(blob, 'cfwriter');
      dialog.close();
    }
  });
}
async function openProtected(file: File) {
  const { unseal, checkDocument, passwordDialog } = await import('./writer-package');
  const box = modal('Open protected Writer file');
  passwordDialog(box, false, async (password) => {
    const { title: name, body, page: layout, sections: parts } = await unseal(await file.arrayBuffer(), password);
    if (parts) {
      if (!Array.isArray(parts.items) || !Number.isInteger(parts.current) || !parts.items[parts.current]) throw Error();
      for (const part of parts.items) {
        if (typeof part.name !== 'string') throw Error();
        checkDocument(part.body);
        editor.schema.nodeFromJSON(part.body).check();
      }
    }
    checkDocument(body);
    editor.schema.nodeFromJSON(body).check();
    if (
      typeof name !== 'string' ||
      !layout ||
      !isPaper(layout.paper) ||
      typeof layout.margin !== 'number' ||
      !Number.isFinite(layout.margin) ||
      layout.margin < 0 ||
      layout.margin > 2 ||
      [layout.leftMargin, layout.rightMargin, layout.bottomMargin].some(
        (v) => v != null && (!Number.isFinite(v) || v < 0.25 || v > 2),
      ) ||
      ![1, 2, 3].includes(layout.columns) ||
      (layout.startNumber != null &&
        (!Number.isInteger(layout.startNumber) || layout.startNumber < 1 || layout.startNumber > 9999)) ||
      !Array.isArray(layout.sources) ||
      !/^#[0-9a-f]{6}$/i.test(layout.paperColor)
    )
      throw Error();
    if (dialog.open && box.querySelector('input[type=password]'))
      await switchTo(
        body,
        name,
        undefined,
        { ...defaultPage, ...layout, landscape: !!layout.landscape, numbered: !!layout.numbered },
        parts,
      );
  });
}
async function myTemplates() {
  const box = modal('Personal templates');
  const input = document.createElement('input');
  input.placeholder = 'Template name';
  input.maxLength = 90;
  box.append(input);
  button(box, 'Save current document as template', async () => {
    if (!input.value.trim()) return;
    try {
      const tx = (await db).transaction('versions', 'readwrite');
      tx.objectStore('versions').add({
        source: 'templates',
        name: input.value.trim(),
        page,
        body: editor.getJSON(),
        sections: sections.snapshot(editor),
        updated: Date.now(),
      });
      tx.oncomplete = () => void myTemplates();
      tx.onabort = () => message('Unable to save this template.');
    } catch {
      message('Unable to save this template.');
    }
  });
  const hint = document.createElement('p');
  hint.textContent = 'Templates include comments and field values. Open a template to start a new copy.';
  box.append(hint);
  try {
    const req = (await db)
      .transaction('versions')
      .objectStore('versions')
      .index('source')
      .openCursor('templates', 'prev');
    req.onsuccess = () => {
      const cursor = req.result;
      if (!cursor) return;
      const item = cursor.value,
        key = cursor.primaryKey,
        wrap = document.createElement('div');
      wrap.className = 'template-entry';
      button(wrap, item.name, () => switchTo(item.body, item.name, undefined, item.page, item.sections));
      button(
        wrap,
        'Delete template',
        async () => {
          if (!confirm('Remove this template?')) return;
          const tx = (await db).transaction('versions', 'readwrite');
          tx.objectStore('versions').delete(key);
          tx.oncomplete = () => wrap.remove();
        },
        Trash2,
      );
      box.append(wrap);
      cursor.continue();
    };
  } catch {
    hint.textContent = 'Template storage unavailable.';
  }
}

const downloads = {
  'Protected Writer copy (.cfwriter)': protect,
  'Word document (.docx)': async () => {
    if (
      !confirm(
        'Download a Word copy? Tabs become sections. Comments and inline text revisions are included. Paragraph breaks export as shown without revision markers. Fields and equations become text. Diagrams become pictures. Page drawings are appended as images at the end of each tab. Formatting may change.',
      )
    )
      return;
    try {
      const target = editor;
      const { wordBlob } = await import('./writer-docx');
      if (target !== editor) return;
      const snapshot = sections.snapshot(editor);
      for (const part of snapshot.items) {
        const images = inkPictures(part.body);
        if (images.length) part.body = { ...part.body, content: [...(part.body.content || []), ...images] };
      }
      const blob = await wordBlob(portableContent(joinSections(snapshot)), {
        ...page,
        privateExport: prefs.privateExport,
      });
      if (target === editor) download(blob, 'docx');
    } catch {
      message('Word export failed. Download HTML to preserve your work.');
    }
  },
  'Current tab (.html)': () =>
    download(
      new Blob(
        [
          '<!doctype html><meta charset="utf-8"><style>img{max-width:100%}table{border-collapse:collapse}td,th{border:1px solid #aaa}</style>',
          exportHtml(),
        ],
        { type: 'text/html' },
      ),
      'html',
    ),
  'Current tab (.txt)': () => download(new Blob([editor.getText()], { type: 'text/plain' }), 'txt'),
  'Print current tab / Save PDF': () => window.print(),
};
el('download').prepend(createElement(Download));
el('download').onclick = () => menu(el('download'), downloads);
for (const kind of ['open', 'image']) {
  const input = el<HTMLInputElement>(kind);
  input.onchange = async () => {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    dialog.close();
    try {
      if (kind === 'image') {
        if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw Error();
        const target = editor;
        const reader = new FileReader();
        reader.onload = () => {
          if (target === editor)
            editor
              .chain()
              .focus()
              .setImage({ src: String(reader.result), alt: file.name })
              .run();
        };
        reader.readAsDataURL(file);
        return;
      }
      if (/\.cfwriter$/i.test(file.name)) {
        await openProtected(file);
        return;
      }
      const name = file.name.replace(/\.[^.]+$/, '');
      if (/\.docx$/i.test(file.name)) {
        const arrayBuffer = await file.arrayBuffer();
        const { readWriterFile } = await import('./writer-import');
        const own = await readWriterFile(arrayBuffer);
        if (own) {
          await switchTo(own.body, name, undefined, { ...defaultPage, ...own.layout });
          return;
        }
        if (
          !confirm(
            'Open a simplified copy? Some formatting, comments and tracked edits may change. Keep the original file.',
          )
        )
          return;
        const mammoth = await import('mammoth');
        const result = await mammoth.convertToHtml({ arrayBuffer });
        await switchTo(clean(result.value), name);
      } else if (/\.html?$/i.test(file.name)) await switchTo(clean(await file.text()), name);
      else if (/\.(txt|md)$/i.test(file.name))
        await switchTo(
          {
            type: 'doc',
            content: (await file.text())
              .split(/\r?\n/)
              .map((text) => ({ type: 'paragraph', content: text ? [{ type: 'text', text }] : [] })),
          },
          name,
        );
      else message('Choose a DOCX, HTML, TXT or Markdown file.');
    } catch {
      message('Unable to read this file. Check its format or try another copy.');
    }
  };
}
const chain = () => editor.chain().focus();
const states: Array<() => void> = [];
function link() {
  const url = prompt('Link address (leave blank to remove)', editor.getAttributes('link').href || 'https://');
  if (url === null) return;
  const c = chain().extendMarkRange('link');
  if (!url) c.unsetLink().run();
  else if (/^(https?:\/\/|mailto:)/i.test(url)) {
    if (editor.state.selection.empty && !editor.isActive('link'))
      chain()
        .insertContent({ type: 'text', text: url, marks: [{ type: 'link', attrs: { href: url } }] })
        .run();
    else c.setLink({ href: url }).run();
  } else message('Use an https, http or mailto link.');
}
const search = el('search'),
  query = el<HTMLInputElement>('query'),
  whole = el<HTMLInputElement>('whole'),
  exact = el<HTMLInputElement>('exact');
let hits: ReturnType<typeof matches> = [],
  index = 0;
function locate(step = 0, select = true) {
  if (search.hidden) return;
  hits = matches(editor, query.value, exact.checked, whole.checked);
  index = hits.length ? (index + step + hits.length) % hits.length : 0;
  el('count').textContent = hits.length ? index + 1 + ' / ' + hits.length : '0 matches';
  if (select && hits.length) editor.chain().setTextSelection(hits[index]).scrollIntoView().run();
}
function find() {
  search.hidden = false;
  const { from, to } = editor.state.selection;
  if (to > from) query.value = editor.state.doc.textBetween(from, to);
  index = 0;
  locate();
  query.focus();
  query.select();
}
function replace(all: boolean) {
  if (!hits.length) return;
  const tr = editor.state.tr;
  const value = el<HTMLInputElement>('replacement').value;
  for (const hit of (all ? hits : [hits[index]]).slice().reverse()) {
    tr.insertText(value, hit.from, hit.to);
  }
  editor.view.dispatch(tr);
  locate();
}
query.oninput =
  whole.onchange =
  exact.onchange =
    () => {
      index = 0;
      locate();
    };
query.onkeydown = (e) => {
  if (e.key === 'Enter') locate(e.shiftKey ? -1 : 1);
};
el('prev').onclick = () => locate(-1);
el('next').onclick = () => locate(1);
el('replace').onclick = () => replace(false);
el('all').onclick = () => replace(true);
el('dismiss').onclick = () => {
  search.hidden = true;
  editor.commands.focus();
};

const review = el('review');
function showNotes() {
  if (review.hidden) return;
  const list = el('notes');
  list.replaceChildren();
  const data = comments(editor);
  if (!data.size) list.textContent = 'Select text and add a note to revisit it later.';
  for (const [key, item] of data) {
    const card = document.createElement('div');
    const go = button(card, item.text, () => chain().setTextSelection(item).scrollIntoView().run());
    go.className = 'quote';
    card.append(Object.assign(document.createElement('p'), { textContent: item.note }));
    for (const reply of item.replies || [])
      card.append(Object.assign(document.createElement('p'), { className: 'reply', textContent: reply }));
    function revise(fields: Record<string, unknown>) {
      const tr = editor.state.tr;
      editor.state.doc.descendants((node, pos) => {
        const mark = node.marks.find((m) => m.type.name === 'comment' && m.attrs.key === key);
        if (mark) tr.addMark(pos, pos + node.nodeSize, mark.type.create({ ...mark.attrs, ...fields }));
      });
      editor.view.dispatch(tr);
    }
    if (item.resolved) card.classList.add('resolved');
    else
      button(card, 'Reply', () =>
        textInput('Reply', (text) => {
          if (text.trim()) revise({ replies: [...(item.replies || []), text.trim()] });
        }),
      );
    button(card, item.resolved ? 'Reopen' : 'Resolve', () => revise({ resolved: !item.resolved }));
    button(card, 'Edit note', () =>
      textInput(
        'Edit comment',
        (note) => {
          if (!note.trim()) return;
          revise({ note });
        },
        item.note,
      ),
    );
    button(card, 'Remove', () => {
      const tr = editor.state.tr;
      editor.state.doc.descendants((node, pos) => {
        const mark = node.marks.find((m) => m.type.name === 'comment' && m.attrs.key === key);
        if (mark) tr.removeMark(pos, pos + node.nodeSize, mark);
      });
      editor.view.dispatch(tr);
    });
    list.append(card);
  }
}
function toggleNotes() {
  review.hidden = !review.hidden;
  showNotes();
}
function annotate() {
  const { from, to } = editor.state.selection;
  if (from === to || !editor.state.doc.textBetween(from, to).trim()) return message('Select some text to comment on.');
  if (editor.state.doc.rangeHasMark(from, to, editor.schema.marks.comment))
    return message('This selection already contains a comment.');
  const box = modal('Add a local comment');
  const note = document.createElement('textarea');
  note.placeholder = 'Write a note…';
  note.maxLength = 2000;
  box.append(note);
  button(box, 'Add comment', () => {
    if (!note.value.trim()) return;
    dialog.close();
    chain()
      .setTextSelection({ from, to })
      .setMark('comment', { note: note.value.trim(), key: crypto.randomUUID() })
      .run();
    review.hidden = false;
    showNotes();
  });
  note.focus();
}
el('comments').prepend(createElement(MessageSquare));
el('comments').onclick = el('closeNotes').onclick = toggleNotes;
el('addNote').onclick = annotate;

async function versions() {
  const box = modal('Version history');
  box.append(
    Object.assign(document.createElement('p'), {
      textContent: 'Keep named versions in this browser. Opening a version creates a separate copy.',
    }),
  );
  const input = document.createElement('input');
  input.placeholder = 'Version name';
  input.maxLength = 80;
  box.append(input);
  const source = id;
  button(box, 'Save version', async () => {
    try {
      if (!revision) changed();
      if (!(await save()) || dirty || source !== id) throw Error();
      const store = (await db).transaction('versions', 'readwrite');
      store.objectStore('versions').add({
        source,
        name: input.value.trim() || 'Snapshot',
        title: title.value,
        body: editor.getJSON(),
        sections: sections.snapshot(editor),
        updated: Date.now(),
        page,
      });
      store.oncomplete = () => {
        if (dialog.open && source === id) void versions();
      };
      store.onabort = () => message('Unable to store this version. Download a copy.');
    } catch {
      message('Unable to save this version. Download a copy.');
    }
  });
  try {
    const req = (await db).transaction('versions').objectStore('versions').index('source').openCursor(source, 'prev');
    req.onsuccess = () => {
      const cursor = req.result;
      if (!cursor) return;
      const v = cursor.value;
      button(box, v.name + ' · ' + new Date(v.updated).toLocaleString(region()) + ' · Open copy', () =>
        switchTo(v.body, v.title + ' (copy)', undefined, v.page, v.sections),
      );
      cursor.continue();
    };
  } catch {
    box.append('Version storage unavailable.');
  }
}
el('history').append(createElement(History));
el('history').onclick = versions;
function applyPage() {
  const [w, h] = paperPx(page.paper);
  article.classList.toggle('pageless', page.pageless);
  article.dataset.width = page.textWidth;
  el('work').classList.toggle('continuous', page.pageless);
  el('pageHeader').textContent = effective(sections.all, sections.index, 'header', page.header).text;
  el('pageFooter').textContent = effective(sections.all, sections.index, 'footer', page.footer).text;
  article.dataset.headerTop = page.headerTop ? String(page.headerTop) : '';
  article.dataset.footerBottom = page.footerBottom ? String(page.footerBottom) : '';
  article.dataset.even = String(page.differentEven);
  el('pageHeader').dataset.even = page.evenHeader;
  el('pageFooter').dataset.even = page.evenFooter;
  article.dataset.first = String(page.differentFirst);
  article.dataset.border = String(page.pageBorder);
  article.dataset.start = String(page.startNumber);
  el('pageHeader').dataset.first = page.firstHeader;
  el('pageFooter').dataset.first = page.firstFooter;
  el('pageFooter').dataset.numbered = String(page.numbered);
  paginate();
  article.style.backgroundColor = page.paperColor;
  article.dataset.watermark = page.watermark ? 'on' : '';
  article.style.setProperty('--watermark', watermarkImage(page.watermark, page.watermarkColor, page.watermarkLayout));
  page.styles = cleanSheet(page.styles);
  page.props = cleanProps(page.props);
  page.tableStyles = cleanTableStyles(page.tableStyles);
  let custom = document.querySelector<HTMLStyleElement>('#custom-styles');
  if (!custom) {
    custom = document.createElement('style');
    custom.id = 'custom-styles';
    document.head.append(custom);
  }
  custom.textContent = cssFor(page.styles) + '\n' + tableCss(page.tableStyles);
  let themed = document.querySelector<HTMLStyleElement>('#design-theme');
  if (!themed) {
    themed = document.createElement('style');
    themed.id = 'design-theme';
    document.head.append(themed);
  }
  themed.textContent =
    designCss(page.theme, page.spacing, 'article .tiptap', { font: page.bodyFont, line: page.spacingLine, after: page.spacingAfter }) +
    '\n' +
    noteCss({ foot: cleanNoteFormat(page.noteFoot, '1, 2, 3'), end: cleanNoteFormat(page.noteEnd, 'i, ii, iii'), footStart: cleanStart(page.noteFootStart), endStart: cleanStart(page.noteEndStart) });
  article.style.setProperty('--body-size', page.bodySize ? (cleanBodySize(page.bodySize) ?? 12) * (96 / 72) + 'px' : '16px');
  article.dataset.grid = cleanGrid(page.grid);
  article.dataset.valign = cleanVAlign(page.vAlign);
  article.style.setProperty('--font-scale', String(cleanFontScale(page.fontScale)));
  article.style.setProperty('--paper-color', page.paperColor);
  article.dataset.hyphens = String(page.hyphenate);
  article.dataset.dir = page.rtl ? 'rtl' : 'ltr';
  paintLineNumbers(article, el('body'), page.lineNumbers);
  article.dataset.design = page.design;
  article.style.setProperty('--columns', page.columns === 1 ? 'auto' : String(page.columns));
  article.style.setProperty('--left-margin', page.leftMargin + 'in');
  article.style.setProperty('--right-margin', page.rightMargin + 'in');
  refreshRuler();
  article.style.setProperty('--paper-width', (page.landscape ? h : w) + 'px');
  article.style.setProperty('--paper-height', (page.landscape ? w : h) + 'px');
  article.style.setProperty('--bottom-margin', page.bottomMargin + 'in');
  article.style.setProperty('--margin', page.margin + 'in');
  let rules = document.querySelector<HTMLStyleElement>('#print-page');
  if (!rules) {
    rules = document.createElement('style');
    rules.id = 'print-page';
    document.head.append(rules);
  }
  const literal = (text: string) =>
    '"' + String(text).replace(/[\\"\n\r\f]/g, (c) => '\\' + c.charCodeAt(0).toString(16) + ' ') + '"';
  const start = Number(page.startNumber) || 1;
  function furniture(header: string, footer: string, numbered: boolean) {
    return (
      '@top-left { content: ' +
      literal(header) +
      ' } @bottom-right { content: ' +
      literal(footer) +
      (numbered ? ' "  " counter(page)' : '') +
      ' }'
    );
  }
  const margins = [page.margin, page.rightMargin, page.bottomMargin, page.leftMargin].map((n) => n + 'in').join(' ');
  rules.textContent =
    '@page { size: ' +
    pageSizeCss(page.paper, page.landscape) +
    '; margin: ' +
    margins +
    '; ' +
    furniture(page.header, page.footer, page.numbered) +
    ' }' +
    (page.differentEven ? '@page :left { ' + furniture(page.evenHeader, page.evenFooter, page.numbered) + ' }' : '') +
    '@page :first { counter-increment: page ' +
    start +
    '; ' +
    (page.differentFirst ? furniture(page.firstHeader, page.firstFooter, false) : '') +
    ' }';
}
function pageSetup() {
  const box = modal('Page setup');
  function pick(label: string, options: string[], current: string) {
    const field = document.createElement('label'),
      select = document.createElement('select');
    options.forEach((v) => select.add(new Option(v, v)));
    select.value = current;
    field.append(label, select);
    box.append(field);
    return select;
  }
  const paper = pick('Paper', PAPER_NAMES, page.paper);
  const direction = pick('Orientation', ['Portrait', 'Landscape'], page.landscape ? 'Landscape' : 'Portrait');
  const columns = pick('Columns', ['1', '2', '3'], String(page.columns));
  const unit = refreshRuler.isInches() ? 'in' : 'cm';
  const factor = unit === 'in' ? 1 : 2.54;
  function lengthInput(label: string, n: number) {
    const field = document.createElement('label'),
      input = document.createElement('input');
    input.type = 'number';
    input.min = String(0.25 * factor);
    input.max = String(2 * factor);
    input.step = 'any';
    input.value = String(+(n * factor).toFixed(5));
    label += ' (' + unit + ')';
    input.required = true;
    field.append(label, input);
    box.append(field);
    return input;
  }
  const margin = lengthInput('Top margin', page.margin),
    bottom = lengthInput('Bottom margin', page.bottomMargin);
  const left = lengthInput('Left margin', page.leftMargin);
  const right = lengthInput('Right margin', page.rightMargin);
  const view = pick('View', ['Pages', 'Pageless'], page.pageless ? 'Pageless' : 'Pages');
  const width = pick('Pageless width', ['Narrow', 'Medium', 'Wide', 'Full'], page.textWidth);
  button(box, 'Apply', () => {
    if (![margin, bottom, left, right].every((i) => i.reportValidity())) return;
    page = {
      ...page,
      columns: Number(columns.value),
      bottomMargin: +bottom.value / factor,
      leftMargin: +left.value / factor,
      rightMargin: +right.value / factor,
      pageless: view.value === 'Pageless',
      textWidth: width.value,
      paper: paper.value,
      landscape: direction.value === 'Landscape',
      margin: Number(margin.value) / factor,
    };
    applyPage();
    changed();
    dialog.close();
  });
}
function focusTyping() {
  const enabled = document.body.classList.toggle('typing');
  el('focus').textContent = enabled ? 'Exit focus' : 'Focus';
  document.body.classList.toggle('focus', enabled);
  editor.view.dispatch(editor.state.tr);
  editor.commands.focus();
}
const nav = document.querySelector('nav')!;
const actions = new Map<string, () => unknown>();
const article = document.querySelector('article')!;
installMoreStyles();
installArrangeStyles();
installViewStyles();
const panes = new Panes(el('work'), document.querySelector('main')!, () => {
  for (const f of states) f();
});
const pageInk = pageDrawing(article, () => editor);
let pageStarts = [0];
const paginate = pageView(article, el('pages'), (ranges) => {
  pageStarts = ranges.map(([top]) => top);
  if (el('work').dataset.flow === 'side') {
    const root = article.querySelector<HTMLElement>('.tiptap');
    if (root) pageStarts = Array.from({ length: fitSideWidth(root, parseFloat(article.style.getPropertyValue('--paper-width')) || 794) }, (_, i) => i);
    el('pages').textContent = 'Page 1 of ' + pageStarts.length;
  }
  refreshRuler.setPages(ranges);
  pageInk.setPages(ranges);
});
const refreshRuler = createRuler(
  el('ruler'),
  article,
  () => editor,
  () => page,
  layout,
);
let panel = bar,
  group = bar,
  row = bar,
  tabName = 'Home';
const tabs = new Map<string, HTMLElement>();
function tab(name: string) {
  tabName = name;
  panel = document.createElement('div');
  panel.className = 'panel';
  panel.hidden = true;
  bar.append(panel);
  tabs.set(name, panel);
  button(nav, name, () => selectTab(name));
}
function selectTab(name: string) {
  if (name !== 'Draw' && pageInk.active()) pageInk.choose('');
  el('collapse').setAttribute('aria-label', 'Collapse ribbon');
  bar.hidden = false;
  el('collapse').replaceChildren(createElement(ChevronUp));
  for (const [key, node] of tabs) node.hidden = key !== name;
  nav.querySelectorAll('button').forEach((b) => b.classList.toggle('selected', b.title === name));
  overflow.fit();
}
function section(name: string) {
  group = document.createElement('div');
  group.className = 'group';
  group.dataset.label = name;
  panel.append(group);
  line();
}
function line() {
  row = document.createElement('div');
  row.className = 'line';
  group.append(row);
}
function tool(name: string, icon: typeof Bold, run: () => unknown, active?: () => boolean, kind = '') {
  const b = button(row, name, run, icon);
  if (kind) {
    b.append(name);
    b.className = kind;
  }
  const tabKey = tabName,
    panelForTool = panel;
  actions.set(tabKey + ' / ' + name, () => {
    if (panelForTool.hidden || bar.hidden) selectTab(tabKey);
    run();
  });
  if (active) states.push(() => b.setAttribute('aria-pressed', String(active())));
  return b;
}
function big(name: string, icon: typeof Bold, run: () => unknown) {
  return tool(name, icon, run, undefined, 'big');
}
function small(name: string, icon: typeof Bold, run: () => unknown) {
  return tool(name, icon, run, undefined, 'small');
}
function choice(name: string, values: string[], run: (v: string) => unknown) {
  const s = document.createElement('select');
  s.title = name;
  s.setAttribute('aria-label', name);
  values.forEach((v) => s.add(new Option(v, v)));
  s.onchange = () => run(s.value);
  const tabKey = tabName;
  actions.set(tabKey + ' / ' + name, () => {
    selectTab(tabKey);
    const target = overflow.reveal(s);
    target.focus();
    if (target instanceof HTMLSelectElement && target.showPicker) {
      try {
        target.showPicker();
      } catch {
        /* Keyboard focus remains on the native control. */
      }
    }
  });
  row.append(s);
  return s;
}
function textInput(label: string, insert: (text: string) => unknown, value = '') {
  const box = modal(label),
    input = document.createElement('textarea');
  input.value = value;
  input.setAttribute('aria-label', label);
  box.append(input);
  button(box, 'Apply', () => {
    dialog.close();
    insert(input.value);
  });
  input.focus();
}
function write(text: string) {
  chain().insertContent({ type: 'text', text }).run();
}
function selection() {
  const { from, to } = editor.state.selection;
  return editor.state.doc.textBetween(from, to, '\n');
}
function caseText(fn: (s: string) => string) {
  if (!selection()) return message('Select text first.');
  write(fn(selection()));
}
function layout(fields: Partial<typeof page>) {
  page = { ...page, ...fields };
  applyPage();
  changed();
  sync();
}
function listOrIndent(n: number) {
  if (editor.isActive('listItem'))
    return n === 1 ? chain().sinkListItem('listItem').run() : chain().liftListItem('listItem').run();
  const type = editor.isActive('heading') ? 'heading' : 'paragraph';
  chain()
    .updateAttributes(type, { indent: Math.max(0, Math.min(12, (editor.getAttributes(type).indent || 0) + n)) })
    .run();
}
function table() {
  const box = modal('Insert table');
  const fields = ['Rows', 'Columns'].map((label) => {
    const input = document.createElement('input');
    input.type = 'number';
    input.min = '1';
    input.max = '50';
    input.value = '3';
    input.setAttribute('aria-label', label);
    box.append(label, input);
    return input;
  });
  button(box, 'Insert table', () => {
    if (!fields.every((f) => f.value && f.reportValidity())) return;
    dialog.close();
    chain().insertTable({ rows: +fields[0].value, cols: +fields[1].value, withHeaderRow: true }).run();
    selectTab('Table Layout');
  });
}
function image() {
  el('image').click();
}
function fileAction(box: HTMLElement, name: string, icon: typeof Bold, act: () => unknown) {
  const b = button(
    box,
    name,
    () => {
      dialog.close();
      act();
    },
    icon,
  );
  b.className = 'file-action';
  b.append(name);
}
function documentName(copy: boolean) {
  const box = modal(copy ? 'Save as' : 'Rename document');
  const field = document.createElement('input');
  field.maxLength = 120;
  field.value = copy ? title.value + ' (copy)' : title.value;
  field.setAttribute('aria-label', 'Document name');
  box.append(field);
  const action = button(
    box,
    copy ? 'Save a local copy' : 'Rename',
    async () => {
      const name = field.value.trim();
      if (!name) return field.focus();
      action.disabled = true;
      if (copy) {
        const before = id;
        const snapshot = sections.snapshot(editor);
        await switchTo(snapshot.items[snapshot.current].body, name, undefined, page, snapshot);
        if (id === before) return;
      } else {
        title.value = name;
        changed();
      }
      if (!(await saveNow()) || dirty)
        return message('Could not save your changes. Export a local copy to keep your work.');
      dialog.close();
      if (!backstage.hidden) void library();
    },
    copy ? CopyPlus : Save,
  );
  action.className = 'file-action';
  action.append(copy ? 'Save a local copy' : 'Rename');
  field.onkeydown = (e) => {
    if (e.key === 'Enter') action.click();
  };
  if (copy) {
    fileAction(box, 'Download a protected copy', FileLock2, protect);
    fileAction(box, 'Save as a template', BookTemplate, myTemplates);
  }
  field.focus();
  field.select();
}
function wordCount() {
  const box = modal('Word count');
  const selected = selection();
  const total = textStatistics(editor.state.doc.textBetween(0, editor.state.doc.content.size, '\n'));
  const part = textStatistics(selected);
  const table = document.createElement('table');
  table.className = 'word-count';
  const head = table.createTHead().insertRow();
  for (const title of ['Measure', ...(selected ? ['Selection'] : []), 'Current tab']) {
    head.append(Object.assign(document.createElement('th'), { textContent: title }));
  }
  const body = table.createTBody();
  ['Words', 'Characters', 'Without spaces', 'Nonempty paragraphs'].forEach((label, i) => {
    const row = body.insertRow();
    row.insertCell().textContent = label;
    if (selected) row.insertCell().textContent = part[i].toLocaleString();
    row.insertCell().textContent = total[i].toLocaleString();
  });
  box.append(table);
  const r = readability(selected || editor.state.doc.textBetween(0, editor.state.doc.content.size, '\n'));
  if (r.words) {
    const stats = document.createElement('table');
    stats.className = 'word-count';
    stats.createCaption().textContent = selected ? 'Writing statistics for the selection' : 'Writing statistics';
    for (const [label, value] of [
      ['Reading time', minutesLabel(r.readingMinutes)],
      ['Speaking time', minutesLabel(r.speakingMinutes)],
      ['Sentences', String(r.sentences)],
      ['Words per sentence', String(r.averageSentence)],
      ['Reading ease (0–100)', r.ease + ' · ' + r.band],
      ['Grade level', String(r.grade)],
      ['Sentences over 25 words', String(r.longSentences)],
      ['Possible passive voice', String(r.passive)],
    ]) {
      const row = stats.createTBody().insertRow();
      row.insertCell().textContent = label;
      row.insertCell().textContent = value;
    }
    box.append(stats);
  }
  button(box, 'Set word goal…', setWordGoal);
}
el('stats').onclick = wordCount;
function watermarkDialog() {
  const box = modal('Watermark');
  const text = Object.assign(document.createElement('input'), { type: 'text', maxLength: 40, value: page.watermark });
  text.setAttribute('aria-label', 'Watermark text');
  text.placeholder = 'DRAFT, CONFIDENTIAL…';
  const color = Object.assign(document.createElement('input'), { type: 'color', value: page.watermarkColor });
  color.setAttribute('aria-label', 'Watermark colour');
  const layoutBox = document.createElement('select');
  layoutBox.setAttribute('aria-label', 'Layout');
  for (const name of ['Diagonal', 'Horizontal']) layoutBox.add(new Option(name, name));
  layoutBox.value = page.watermarkLayout;
  box.append('Text', text, 'Colour', color, 'Layout', layoutBox);
  button(box, 'Apply', () => {
    dialog.close();
    layout({ watermark: text.value.trim(), watermarkColor: color.value, watermarkLayout: layoutBox.value as 'Diagonal' | 'Horizontal' });
  });
  button(box, 'Remove watermark', () => {
    dialog.close();
    layout({ watermark: '' });
  });
  text.focus();
}
function selectionPane() {
  const box = modal('Selection pane');
  const list = listObjects(editor);
  if (!list.length) {
    box.append('This document has no pictures, shapes or text boxes.');
    return;
  }
  const holder = document.createElement('div');
  holder.className = 'selection-pane';
  box.append(holder);
  const draw = () => {
    holder.replaceChildren();
    listObjects(editor).forEach((o, i) => {
      const row = document.createElement('div');
      row.style.cssText = 'display:flex;gap:6px;align-items:center;margin:4px 0';
      const name = document.createElement('span');
      name.style.cssText = 'flex:1;opacity:' + (o.hidden ? '.5' : '1');
      name.textContent = `${i + 1}. ${o.type}: ${o.label}${o.z ? ` (layer ${o.z})` : ''}`;
      row.append(name);
      button(row, 'Select', () => {
        dialog.close();
        selectAt(editor, o.pos);
      });
      button(row, o.hidden ? 'Show' : 'Hide', () => {
        setHidden(editor, o.pos, !o.hidden);
        draw();
      });
      button(row, 'Forward', () => {
        shiftZ(editor, 1, o.pos);
        draw();
      });
      button(row, 'Backward', () => {
        shiftZ(editor, -1, o.pos);
        draw();
      });
      holder.append(row);
    });
  };
  draw();
}
function field2(box: HTMLElement, label: string, control: HTMLElement) {
  const wrap = document.createElement('label');
  wrap.className = 'style-field';
  wrap.append(label, control);
  box.append(wrap);
  return control;
}
function captionDialog() {
  const box = modal('Insert caption');
  const label = field2(box, 'Label', selectInput([...CAPTION_LABELS], 'Figure')) as HTMLSelectElement;
  const where = field2(box, 'Position', selectInput(['Below the selected item', 'Above the selected item'], 'Below the selected item')) as HTMLSelectElement;
  const text = textField(box, 'Caption text (optional)', '', 160);
  const note = statusLine(box);
  button(box, 'Insert caption', () => {
    dialog.close();
    note.textContent = insertCaption(editor, label.value, text.value, where.value.startsWith('Above') ? 'above' : 'below') + ' inserted';
    status.textContent = note.textContent;
  });
}
function noteOptionsDialog() {
  const box = modal('Footnote and endnote options');
  const foot = field2(box, 'Footnote numbering', selectInput([...NOTE_FORMATS], cleanNoteFormat(page.noteFoot, '1, 2, 3'))) as HTMLSelectElement;
  const footStart = field2(box, 'Footnotes start at', Object.assign(document.createElement('input'), { type: 'number', min: '1', max: '999', value: String(page.noteFootStart) })) as HTMLInputElement;
  const end = field2(box, 'Endnote numbering', selectInput([...NOTE_FORMATS], cleanNoteFormat(page.noteEnd, 'i, ii, iii'))) as HTMLSelectElement;
  const endStart = field2(box, 'Endnotes start at', Object.assign(document.createElement('input'), { type: 'number', min: '1', max: '999', value: String(page.noteEndStart) })) as HTMLInputElement;
  button(box, 'Apply', () => {
    dialog.close();
    layout({ noteFoot: foot.value, noteEnd: end.value, noteFootStart: cleanStart(footStart.value), noteEndStart: cleanStart(endStart.value) });
  });
}
function spreadsheetDialog() {
  const box = modal('Insert spreadsheet');
  const num = (label: string, value: number, max: number) => field2(box, label, Object.assign(document.createElement('input'), { type: 'number', min: '1', max: String(max), value: String(value) })) as HTMLInputElement;
  const rows = num('Rows of data', 5, 30), cols = num('Columns', 4, 10);
  const sample = Object.assign(document.createElement('input'), { type: 'checkbox', checked: true });
  field2(box, 'Fill with sample numbers', sample);
  const totals = Object.assign(document.createElement('input'), { type: 'checkbox', checked: true });
  field2(box, 'Add a totals row (=SUM)', totals);
  box.append('Type formulas such as =SUM(B2:B5) or =B2*C2 in any cell, then press Calculate in Table Layout.');
  button(box, 'Insert', () => {
    const r = Math.min(30, Math.max(1, Math.round(+rows.value) || 5)), c = Math.min(10, Math.max(1, Math.round(+cols.value) || 4));
    dialog.close();
    const start = editor.state.selection.from;
    chain().insertContent([buildTable(r, c, sample.checked, totals.checked), { type: 'paragraph' }]).run();
    let tableAt = -1;
    editor.state.doc.descendants((n, pos) => {
      if (tableAt < 0 && n.type.name === 'table' && pos >= start - 1) tableAt = pos;
    });
    if (totals.checked && tableAt >= 0) calculateTable(editor, false, tableAt + 4);
  });
}
function modelDialog() {
  const box = modal('Insert 3D model');
  const file = Object.assign(document.createElement('input'), { type: 'file', accept: '.stl,.obj,.ply,.glb,.gltf' });
  field2(box, 'Model file (STL, OBJ, PLY, GLB, glTF)', file);
  const angle = field2(box, 'View', selectInput([...ANGLES], 'Isometric')) as HTMLSelectElement;
  const bg = field2(box, 'Background', selectInput(['Transparent', 'White', 'Light grey'], 'Transparent')) as HTMLSelectElement;
  const note = statusLine(box);
  button(box, 'Insert picture of the model', async () => {
    const f = file.files?.[0];
    if (!f) return void (note.textContent = 'Choose a model file first.');
    if (!modelExt(f.name)) return void (note.textContent = 'Choose an STL, OBJ, PLY, GLB or glTF file.');
    note.textContent = 'Rendering…';
    try {
      const src = await modelSnapshot(f, { angle: angle.value as ModelAngle, background: bg.value === 'White' ? '#ffffff' : bg.value === 'Light grey' ? '#eef1f5' : null });
      dialog.close();
      chain().insertContent({ type: 'image', attrs: { src, alt: '3D model: ' + f.name } }).run();
      status.textContent = 'Inserted a picture of ' + f.name + ' (it is a snapshot, not an interactive model)';
    } catch (e) {
      note.textContent = e instanceof Error ? e.message : 'That model could not be shown.';
    }
  });
}
function penDialog() {
  const box = modal('Add pen');
  const name = textField(box, 'Pen name', '', 24);
  const base = field2(box, 'Behaves like', selectInput([...PEN_BASES], 'Pen')) as HTMLSelectElement;
  const color = field2(box, 'Colour', Object.assign(document.createElement('input'), { type: 'color', value: '#1d4ed8' })) as HTMLInputElement;
  const width = field2(box, 'Thickness (1 to 40)', Object.assign(document.createElement('input'), { type: 'number', min: '1', max: '40', value: '4' })) as HTMLInputElement;
  const note = statusLine(box);
  button(box, 'Add pen', () => {
    const next = addPen(loadPens(), { name: name.value, base: base.value, color: color.value, width: +width.value });
    if (typeof next === 'string') return void (note.textContent = next);
    if (!savePens(next)) return void (note.textContent = 'Your browser blocked saving here.');
    dialog.close();
    renderPens();
    status.textContent = `Pen “${name.value.trim()}” added`;
  });
  const saved = loadPens();
  if (saved.length) {
    box.append('Your pens:');
    for (const p of saved)
      button(box, 'Remove ' + p.name, () => {
        savePens(removePen(loadPens(), p.name));
        dialog.close();
        renderPens();
      });
  }
}
function pageColorDialog() {
  const box = modal('Page color');
  const color = Object.assign(document.createElement('input'), { type: 'color', value: page.paperColor });
  color.setAttribute('aria-label', 'Page colour');
  box.append(color);
  button(box, 'Apply', () => {
    dialog.close();
    layout({ paperColor: color.value });
  });
  button(box, 'No color', () => {
    dialog.close();
    layout({ paperColor: '#ffffff' });
  });
}
function setStyles(next: StyleSheet) {
  layout({ styles: next });
  for (const def of Object.values(next)) actions.set('Home / ' + def.name, () => setStyle(def.name));
}
function field(box: HTMLElement, label: string, input: HTMLElement) {
  const wrap = document.createElement('label');
  wrap.className = 'style-field';
  wrap.append(label, input);
  box.append(wrap);
  return input;
}
function stylePane() {
  const box = modal('Styles');
  const used = usage(editor);
  const list = document.createElement('div');
  list.className = 'style-list';
  const rows: [string, StyleDef | null][] = [
    ...BUILT_IN.map((n): [string, null] => [n, null]),
    ...Object.values(page.styles).map((d): [string, StyleDef] => [d.name, d]),
  ];
  for (const [name, def] of rows) {
    const r = document.createElement('div');
    r.className = 'style-row';
    const info = document.createElement('div');
    info.append(
      Object.assign(document.createElement('strong'), { textContent: name }),
      Object.assign(document.createElement('small'), {
        textContent: (def ? describe(def) + (def.kind === 'character' ? ' · character style' : '') : 'Built in') + (used.get(name) ? ' · used ' + used.get(name) + '×' : ''),
      }),
    );
    r.append(info);
    button(r, 'Apply', () => {
      dialog.close();
      setStyle(name);
    });
    if (def) {
      button(r, 'Modify', () => modifyStyle(name));
      button(r, 'Update to match selection', () => {
        const fresh = styleFromSelection(editor, name, def.kind);
        if (!fresh) return message('Could not read the selection’s formatting.');
        setStyles({ ...page.styles, [name]: fresh });
        stylePane();
      });
      button(r, 'Delete', () => {
        const count = detach(editor, name);
        const { [name]: _gone, ...rest } = page.styles;
        setStyles(rest);
        stylePane();
        status.textContent = count ? 'Deleted “' + name + '” and removed it from ' + count + ' place' + (count === 1 ? '' : 's') : 'Deleted “' + name + '”';
      });
    }
    list.append(r);
  }
  box.append(list);
  button(box, 'Create a style…', createStyle);
}
function createStyle() {
  const box = modal('Create a style');
  const name = Object.assign(document.createElement('input'), { type: 'text', maxLength: 40 });
  name.setAttribute('aria-label', 'Style name');
  name.placeholder = 'Style name';
  const kind = document.createElement('select');
  kind.setAttribute('aria-label', 'Style type');
  kind.add(new Option('Paragraph style (whole paragraphs)', 'paragraph'));
  kind.add(new Option('Character style (selected text)', 'character'));
  box.append('Name', name, 'Type', kind, 'The style starts from the formatting at your cursor or selection.');
  const note = document.createElement('p');
  note.setAttribute('role', 'status');
  box.append(note);
  button(box, 'Create', () => {
    const n = cleanName(name.value);
    if (!n) return void (note.textContent = 'Give the style a name.');
    if (BUILT_IN.includes(n) || page.styles[n]) return void (note.textContent = 'A style called “' + n + '” already exists.');
    if (Object.keys(page.styles).length >= 60) return void (note.textContent = 'A document can have 60 custom styles.');
    const def = styleFromSelection(editor, n, kind.value as StyleDef['kind']);
    if (!def) return void (note.textContent = 'Could not read the formatting.');
    setStyles({ ...page.styles, [n]: def });
    dialog.close();
    setStyle(n);
    status.textContent = 'Created “' + n + '”';
  });
  name.focus();
}
function modifyStyle(name: string) {
  const def = page.styles[name];
  if (!def) return;
  const box = modal('Modify style · ' + name);
  const text = (v: string | number | undefined) => Object.assign(document.createElement('input'), { type: 'text', value: v === undefined ? '' : String(v) });
  const font = field(box, 'Font', text(def.font)) as HTMLInputElement;
  const size = field(box, 'Size (pt)', Object.assign(document.createElement('input'), { type: 'number', min: '4', max: '144', value: def.size === undefined ? '' : String(def.size) })) as HTMLInputElement;
  const color = field(box, 'Colour', Object.assign(document.createElement('input'), { type: 'color', value: def.color ?? '#000000' })) as HTMLInputElement;
  const checks = (['bold', 'italic', 'underline'] as const).map((k) => {
    const c = Object.assign(document.createElement('input'), { type: 'checkbox', checked: !!def[k] });
    field(box, k[0].toUpperCase() + k.slice(1), c);
    return [k, c] as const;
  });
  let paragraph: Record<string, HTMLInputElement | HTMLSelectElement> = {};
  if (def.kind === 'paragraph') {
    const align = document.createElement('select');
    align.add(new Option('Default', ''));
    for (const a of ['left', 'center', 'right', 'justify']) align.add(new Option(a[0].toUpperCase() + a.slice(1), a));
    align.value = def.align ?? '';
    field(box, 'Alignment', align);
    const numeric = (label: string, v: number | undefined, step = '1') =>
      field(box, label, Object.assign(document.createElement('input'), { type: 'number', step, value: v === undefined ? '' : String(v) })) as HTMLInputElement;
    paragraph = {
      align,
      before: numeric('Space before (pt)', def.before),
      after: numeric('Space after (pt)', def.after),
      lineHeight: numeric('Line height (×)', def.lineHeight, '0.05'),
      firstLine: numeric('First-line indent (pt)', def.firstLine),
      keepNext: Object.assign(document.createElement('input'), { type: 'checkbox', checked: !!def.keepNext }),
    };
    field(box, 'Keep with next', paragraph.keepNext);
  }
  const number = (el: HTMLInputElement | HTMLSelectElement | undefined) => (el && el.value !== '' ? Number(el.value) : undefined);
  button(box, 'Save', () => {
    const next = cleanStyle({
      name,
      kind: def.kind,
      font: font.value.trim() || undefined,
      size: number(size),
      color: color.value === '#000000' && !def.color ? undefined : color.value,
      ...Object.fromEntries(checks.map(([k, c]) => [k, c.checked])),
      align: (paragraph.align as HTMLSelectElement | undefined)?.value || undefined,
      before: number(paragraph.before),
      after: number(paragraph.after),
      lineHeight: number(paragraph.lineHeight),
      firstLine: number(paragraph.firstLine),
      keepNext: (paragraph.keepNext as HTMLInputElement | undefined)?.checked,
    });
    if (!next) return message('Those settings could not be saved.');
    setStyles({ ...page.styles, [name]: next });
    stylePane();
  });
}
function styleInspector() {
  const box = modal('Style inspector');
  const type = editor.isActive('heading') ? 'heading' : 'paragraph';
  const block = editor.getAttributes(type);
  const marks = editor.getAttributes('textStyle');
  const charName = editor.getAttributes('charStyle').name;
  const rows: [string, string][] = [
    ['Paragraph style', block.pstyle || (type === 'heading' ? 'Heading ' + block.level : 'Normal')],
    ['Character style', charName || 'None'],
    ['Font', marks.fontFamily || 'Inter (default)'],
    ['Size', marks.fontSize || '12pt (default)'],
    ['Colour', marks.color || 'Automatic'],
    ['Alignment', block.textAlign || 'Left'],
    ['Direct paragraph formatting', block.blockStyle ? Object.keys(block.blockStyle).filter((k) => block.blockStyle[k]).join(', ') || 'None' : 'None'],
  ];
  const table = document.createElement('table');
  table.className = 'word-count';
  for (const [k, v] of rows) {
    const row = table.insertRow();
    row.insertCell().textContent = k;
    row.insertCell().textContent = String(v);
  }
  box.append(table);
  const def = page.styles[block.pstyle] ?? page.styles[charName];
  if (def) box.append(Object.assign(document.createElement('p'), { textContent: '“' + def.name + '”: ' + describe(def) }));
}
function textField(box: HTMLElement, label: string, value = '', max = 120) {
  const input = Object.assign(document.createElement('input'), { type: 'text', maxLength: max, value });
  input.setAttribute('aria-label', label);
  const wrap = document.createElement('label');
  wrap.className = 'style-field';
  wrap.append(label, input);
  box.append(wrap);
  return input;
}
function statusLine(box: HTMLElement) {
  const note = document.createElement('p');
  note.setAttribute('role', 'status');
  box.append(note);
  return note;
}
function coverDialog(style: CoverStyle) {
  const box = modal('Cover page · ' + style);
  const f = {
    title: textField(box, 'Title', page.props.title || title.value),
    subtitle: textField(box, 'Subtitle'),
    author: textField(box, 'Author', page.props.author || prefs.name),
    date: textField(box, 'Date', new Date().toLocaleDateString(undefined, { dateStyle: 'long' })),
  };
  button(box, 'Insert cover page', () => {
    dialog.close();
    editor
      .chain()
      .focus()
      .insertContentAt(0, coverPage(style, { title: f.title.value, subtitle: f.subtitle.value, author: f.author.value, date: f.date.value }))
      .run();
    editor.commands.setTextSelection(1);
  });
  f.title.select();
}
function bookmarkDialog() {
  const box = modal('Bookmark');
  const name = textField(box, 'Bookmark name', cleanKey(selection()));
  const note = statusLine(box);
  button(box, 'Add', () => {
    const n = cleanKey(name.value);
    if (!n) return void (note.textContent = 'Give the bookmark a name.');
    if (editor.state.selection.empty) return void (note.textContent = 'Select the text to bookmark first.');
    if (findBookmark(editor, n) >= 0) return void (note.textContent = 'A bookmark called “' + n + '” already exists.');
    dialog.close();
    chain().setMark('bookmark', { name: n }).run();
  });
  const names = crossRefTargets(editor).filter((t) => t.kind === 'Bookmark');
  if (names.length) box.append(Object.assign(document.createElement('h3'), { textContent: 'Existing bookmarks' }));
  for (const t of names) {
    const row = document.createElement('div');
    row.className = 'style-row';
    row.append(Object.assign(document.createElement('strong'), { textContent: t.label }));
    button(row, 'Go to', () => {
      dialog.close();
      const at = findBookmark(editor, t.name);
      if (at >= 0) chain().setTextSelection(at + 1).scrollIntoView().run();
    });
    button(row, 'Delete', () => {
      const mark = editor.schema.marks.bookmark;
      const tr = editor.state.tr;
      editor.state.doc.descendants((node, pos) => {
        if (node.isText && node.marks.some((m) => m.type === mark && m.attrs.name === t.name)) tr.removeMark(pos, pos + node.nodeSize, mark.create({ name: t.name }));
        return true;
      });
      editor.view.dispatch(tr);
      bookmarkDialog();
    });
    box.append(row);
  }
  name.focus();
}
function crossReferenceDialog() {
  const box = modal('Cross-reference');
  const targets = crossRefTargets(editor);
  if (!targets.length) return void box.append('Add a bookmark or a heading first, then refer to it from here.');
  const list = document.createElement('div');
  list.className = 'style-list';
  for (const t of targets) {
    const row = document.createElement('div');
    row.className = 'style-row';
    const info = document.createElement('div');
    info.append(Object.assign(document.createElement('strong'), { textContent: t.label }), Object.assign(document.createElement('small'), { textContent: t.kind }));
    row.append(info);
    button(row, 'Insert link', () => {
      if (t.kind === 'Heading' && !ensureHeadingBookmark(editor, t.name)) return message('That heading could not be linked.');
      dialog.close();
      chain()
        .insertContent({ type: 'text', text: t.label, marks: [{ type: 'link', attrs: { href: '#' + bookmarkId(t.name) } }] })
        .run();
    });
    list.append(row);
  }
  box.append(list);
}
function insertTextBox() {
  const box = modal('Text box');
  const side = document.createElement('select');
  side.setAttribute('aria-label', 'Alignment');
  for (const [v, l] of [['none', 'Left'], ['right', 'Right']]) side.add(new Option(l, v));
  box.append('Alignment', side);
  button(box, 'Insert', () => {
    dialog.close();
    const selected = editor.state.selection.content().content.toJSON() as JSONContent[];
    const content = !editor.state.selection.empty && selected.length && selected.every((n) => n.type === 'paragraph' || n.type === 'heading') ? selected : [{ type: 'paragraph' }];
    chain().insertContent({ type: 'textBox', attrs: { float: side.value }, content }).run();
  });
}
function signatureDialog() {
  const box = modal('Signature line');
  const signer = textField(box, 'Signer');
  const role = textField(box, 'Title or role');
  button(box, 'Insert', () => {
    dialog.close();
    chain().insertContent([{ type: 'signatureLine', attrs: { signer: cleanKey(signer.value), role: cleanKey(role.value) } }, { type: 'paragraph' }]).run();
  });
  signer.focus();
}
function propertiesDialog() {
  const box = modal('Document properties');
  const fields = Object.fromEntries(PROPERTY_KEYS.map((k) => [k, textField(box, k[0].toUpperCase() + k.slice(1), page.props[k], 200)])) as Record<string, HTMLInputElement>;
  button(box, 'Save', () => {
    layout({ props: cleanProps(Object.fromEntries(PROPERTY_KEYS.map((k) => [k, fields[k].value]))) });
    dialog.close();
  });
  box.append(Object.assign(document.createElement('h3'), { textContent: 'Insert a property into the text' }));
  const row = document.createElement('div');
  row.className = 'emoji-grid quick';
  for (const k of PROPERTY_KEYS)
    button(row, k[0].toUpperCase() + k.slice(1), () => {
      const value = fields[k].value.trim();
      if (!value) return void (fields[k].focus());
      layout({ props: cleanProps(Object.fromEntries(PROPERTY_KEYS.map((x) => [x, fields[x].value]))) });
      dialog.close();
      insertText(value);
    });
  box.append(row);
}
const partsKey = 'cf-writer-quick-parts';
function loadParts(): Part[] {
  try {
    return parseParts(localStorage.getItem(partsKey));
  } catch {
    return [];
  }
}
function saveParts(parts: Part[]) {
  try {
    localStorage.setItem(partsKey, JSON.stringify(parts));
    return true;
  } catch {
    return false;
  }
}
function quickParts() {
  const box = modal('Quick parts');
  const parts = loadParts();
  const name = textField(box, 'Save the selection as', '', 40);
  const note = statusLine(box);
  button(box, 'Save selection', () => {
    const next = withPart(parts, name.value, editor.state.selection.empty ? [] : (editor.state.selection.content().content.toJSON() as JSONContent[]));
    if (typeof next === 'string') return void (note.textContent = next);
    if (!saveParts(next)) return void (note.textContent = 'Your browser blocked saving here.');
    quickParts();
  });
  if (!parts.length) return void box.append('Saved parts appear here, ready to insert in any document on this device.');
  const list = document.createElement('div');
  list.className = 'style-list';
  for (const part of parts) {
    const row = document.createElement('div');
    row.className = 'style-row';
    row.append(Object.assign(document.createElement('strong'), { textContent: part.name }));
    button(row, 'Insert', () => {
      dialog.close();
      chain().insertContent(part.content).run();
    });
    button(row, 'Delete', () => {
      saveParts(parts.filter((p) => p.name !== part.name));
      quickParts();
    });
    list.append(row);
  }
  box.append(list);
}
async function fileToHtml(file: File): Promise<string> {
  if (/\.docx$/i.test(file.name)) return clean((await (await import('mammoth')).convertToHtml({ arrayBuffer: await file.arrayBuffer() })).value);
  if (/\.html?$/i.test(file.name)) return clean(await file.text());
  if (/\.(md|markdown)$/i.test(file.name)) return clean(markdownToHtml(await file.text()));
  return plainToHtml(await file.text());
}
function compareFiles(combine: boolean) {
  const input = Object.assign(document.createElement('input'), { type: 'file', accept: '.txt,.md,.markdown,.html,.htm,.docx' });
  input.onchange = async () => {
    const file = input.files?.[0];
    if (!file) return;
    if (file.size > 10_000_000) return message('Choose a file under 10 MB.');
    try {
      const html = await fileToHtml(file);
      if (!html.trim()) return message('That file has no text to compare.');
      const holder = document.createElement('div');
      holder.innerHTML = html;
      const json = PmDOMParser.fromSchema(editor.schema).parse(holder).toJSON();
      const { doc, stats } = compareDocs(editor.getJSON(), json, { author: prefs.name || 'Writer', keepRevisions: combine });
      if (!stats.inserted && !stats.deleted) return message('The two documents have the same text. Nothing to ' + (combine ? 'combine.' : 'compare.'));
      chain().setContent(doc).run();
      status.textContent = `${combine ? 'Combined' : 'Compared'} with ${file.name}: ${stats.inserted} words added, ${stats.deleted} removed. Review them under Changes.`;
    } catch {
      message('Unable to read this file. Check its format or try another copy.');
    }
  };
  input.click();
}
function thesaurusDialog() {
  const box = modal('Thesaurus');
  const { from, to } = editor.state.selection;
  const word = textField(box, 'Word', to > from ? editor.state.doc.textBetween(from, Math.min(to, from + 40)).trim() : '', 40);
  const note = statusLine(box);
  box.append('Looking a word up sends only that word to ' + THESAURUS_HOST + '.');
  const list = document.createElement('div');
  box.append(list);
  const show = (title: string, words: string[]) => {
    if (!words.length) return;
    list.append(Object.assign(document.createElement('h3'), { textContent: title }));
    for (const w of words)
      button(list, w, () => {
        dialog.close();
        const sel = editor.state.selection;
        if (sel.empty) chain().insertContent(w).run();
        else chain().insertContentAt({ from: sel.from, to: sel.to }, w).run();
      });
  };
  const run = async () => {
    list.replaceChildren();
    note.textContent = 'Looking up…';
    try {
      const r = await thesaurusLookup(word.value);
      note.textContent = r.synonyms.length || r.related.length ? 'Choose a word to replace the selection.' : 'No matches found.';
      show('Synonyms', r.synonyms);
      show('Related words', r.related);
    } catch (e) {
      note.textContent = e instanceof Error ? e.message : 'Lookup failed.';
    }
  };
  button(box, 'Look up', run);
  if (word.value) void run();
}
function graphicTools(kind: 'chart' | 'diagram') {
  const need = () => {
    const c = currentGraphic(editor);
    if (!c || kindOf(c.graphic) !== kind) return void message('Select a ' + (kind === 'chart' ? 'chart' : 'SmartArt diagram') + ' first.');
    return c.graphic;
  };
  const fix = (r: string | null) => { if (r) message(r); };
  return { need, fix };
}
async function textFromFile() {
  const input = Object.assign(document.createElement('input'), { type: 'file', accept: '.txt,.md,.markdown,.html,.htm,.docx' });
  input.onchange = async () => {
    const file = input.files?.[0];
    if (!file) return;
    if (file.size > 10_000_000) return message('Choose a file under 10 MB.');
    try {
      let html: string;
      if (/\.docx$/i.test(file.name)) html = clean((await (await import('mammoth')).convertToHtml({ arrayBuffer: await file.arrayBuffer() })).value);
      else if (/\.html?$/i.test(file.name)) html = clean(await file.text());
      else if (/\.(md|markdown)$/i.test(file.name)) html = clean(markdownToHtml(await file.text()));
      else html = plainToHtml(await file.text());
      if (!html.trim()) return message('That file has no text to insert.');
      chain().insertContent(html).run();
    } catch {
      message('Unable to read this file. Check its format or try another copy.');
    }
  };
  input.click();
}
const needTable = () => {
  const t = findTable(editor);
  if (!t) message('Put the cursor in a table first.');
  return t;
};
const tableDom = (t: { pos: number }) => (editor.view.nodeDOM(t.pos) as HTMLElement | null)?.querySelector('table') ?? null;
function numberDialog(heading: string, label: string, value: number, min: number, max: number, apply: (n: number) => string | null) {
  const box = modal(heading);
  const input = textField(box, label, String(value));
  Object.assign(input, { type: 'number', min: String(min), max: String(max), step: 'any' });
  const note = statusLine(box);
  const run = () => {
    const n = Number(input.value);
    if (!input.value.trim() || !Number.isFinite(n) || n < min || n > max) return void (note.textContent = 'Enter a number from ' + min + ' to ' + max + '.');
    const err = apply(n);
    if (err) return void (note.textContent = err);
    dialog.close();
  };
  button(box, 'Apply', run);
  input.onkeydown = (e) => e.key === 'Enter' && run();
  input.select();
}
const clearWidths = () => {
  const t = findTable(editor);
  if (t) setColumnWidths(editor, t, Array(t.map.width).fill(null));
};
function autoFit(kind: 'window' | 'contents' | 'fixed') {
  if (!needTable()) return;
  if (kind !== 'fixed') clearWidths();
  setTableAttrs(editor, { fit: kind });
}
function rowHeightDialog() {
  const t = needTable();
  if (!t) return;
  const rect = selectedRect(editor, t);
  const row = rect ? tableDom(t)?.rows[rect.top] : null;
  numberDialog('Row height', 'Height in points (selected rows)', Math.round((row?.offsetHeight ?? 32) * 0.75), 8, 600, (n) => setRowHeights(editor, 'selected', n));
}
function columnWidthDialog() {
  const t = needTable();
  if (!t) return;
  const rect = selectedRect(editor, t);
  const now = rect ? columnWidths(t)[rect.left] ?? tableDom(t)?.rows[0]?.cells[rect.left]?.offsetWidth ?? 100 : 100;
  numberDialog('Column width', 'Width in pixels (selected columns)', Math.round(now), 24, 1200, (n) => setSelectedColumnWidth(editor, n));
}
function distribute(kind: 'rows' | 'columns') {
  const t = needTable();
  const dom = t && tableDom(t);
  if (!t || !dom) return;
  if (kind === 'columns') return void distributeColumns(editor, dom.offsetWidth);
  const heights = Array.from(dom.rows, (r) => r.offsetHeight * 0.75);
  setRowHeights(editor, 'all', Math.max(8, Math.round(heights.reduce((a, b) => a + b, 0) / heights.length)));
}
function cellMarginsDialog() {
  const t = needTable();
  if (t) numberDialog('Cell margins', 'Space inside each cell, in points', t.node.attrs.margins ?? 6, 0, 24, (n) => setTableAttrs(editor, { margins: n }));
}
function borderPainter() {
  const t = needTable();
  if (!t) return;
  const box = modal('Border painter');
  const color = Object.assign(document.createElement('input'), { type: 'color', value: t.node.attrs.borderColor ?? '#aaaaaa' });
  color.setAttribute('aria-label', 'Border colour');
  const width = textField(box, 'Width in points', String(t.node.attrs.borderWidth ?? 1));
  Object.assign(width, { type: 'number', min: '0.25', max: '6', step: '0.25' });
  box.append('Colour', color);
  const note = statusLine(box);
  button(box, 'Apply to table borders', () => {
    const w = Number(width.value);
    if (!Number.isFinite(w) || w < 0.25 || w > 6) return void (note.textContent = 'Width must be from 0.25 to 6 points.');
    setTableAttrs(editor, { borderColor: color.value, borderWidth: w, edges: t.node.attrs.edges === 'none' ? 'all' : t.node.attrs.edges });
    dialog.close();
  });
  button(box, 'Reset', () => {
    setTableAttrs(editor, { borderColor: null, borderWidth: null });
    dialog.close();
  });
}
function insertGrid() {
  const box = modal('Insert table');
  const label = document.createElement('p');
  label.setAttribute('role', 'status');
  label.textContent = 'Choose the size';
  const grid = document.createElement('div');
  grid.className = 'table-grid';
  const paint = (r: number, c: number) => {
    grid.querySelectorAll<HTMLElement>('button').forEach((b) => b.classList.toggle('on', +b.dataset.r! <= r && +b.dataset.c! <= c));
    label.textContent = r ? c + ' columns × ' + r + ' rows' : 'Choose the size';
  };
  for (let r = 1; r <= 8; r++)
    for (let c = 1; c <= 10; c++) {
      const b = Object.assign(document.createElement('button'), { type: 'button' });
      b.dataset.r = String(r);
      b.dataset.c = String(c);
      b.setAttribute('aria-label', c + ' columns by ' + r + ' rows');
      b.onmouseenter = b.onfocus = () => paint(r, c);
      b.onclick = () => {
        dialog.close();
        chain().insertTable({ rows: r, cols: c, withHeaderRow: true }).run();
        selectTab('Table Layout');
      };
      grid.append(b);
    }
  grid.onmouseleave = () => paint(0, 0);
  box.append(grid, label);
}
function insertQuickTable(name: QuickTable) {
  chain().insertContent([quickTable(name), { type: 'paragraph' }]).run();
  selectTab('Table Layout');
}
function tableStyleDialog(editing?: string) {
  const box = modal(editing ? 'Modify table style' : 'New table style');
  const t = findTable(editor);
  const base: TableStyle = (editing && page.tableStyles[editing]) || { header: '#255571', headerText: '#ffffff', band: '#edf5f9', border: '#aaaaaa' };
  const name = textField(box, 'Style name', editing ?? '', 30);
  if (editing) name.readOnly = true;
  const picks = Object.fromEntries(
    (['header', 'headerText', 'band', 'border'] as const).map((k) => {
      const input = Object.assign(document.createElement('input'), { type: 'color', value: base[k] });
      const text = { header: 'Header fill', headerText: 'Header text', band: 'Banded row fill', border: 'Border colour' }[k];
      input.setAttribute('aria-label', text);
      const wrap = document.createElement('label');
      wrap.className = 'style-field';
      wrap.append(text, input);
      box.append(wrap);
      return [k, input];
    }),
  ) as Record<keyof TableStyle, HTMLInputElement>;
  const note = statusLine(box);
  button(box, editing ? 'Save style' : 'Create style', () => {
    const n = tableStyleName(name.value);
    if (!n) return void (note.textContent = 'Give the style a name.');
    if (!editing && page.tableStyles[n]) return void (note.textContent = 'A style called “' + n + '” already exists.');
    if (!editing && Object.keys(page.tableStyles).length >= MAX_TABLE_STYLES) return void (note.textContent = 'You can keep ' + MAX_TABLE_STYLES + ' table styles; delete one first.');
    const def = Object.fromEntries((Object.keys(picks) as (keyof TableStyle)[]).map((k) => [k, picks[k].value])) as unknown as TableStyle;
    layout({ tableStyles: { ...page.tableStyles, [n]: def } });
    if (t && !editing) setTableAttrs(editor, { look: styleLook(n) });
    dialog.close();
  });
  (editing ? picks.header : name).focus();
}
function pickTableStyle(anchor: HTMLElement, run: (name: string) => unknown, empty = 'Create a table style first.') {
  const names = Object.keys(page.tableStyles);
  if (!names.length) return message(empty);
  menu(anchor, Object.fromEntries(names.map((n) => [n, () => run(n)])));
}
function deleteTableStyle(name: string) {
  const rest = { ...page.tableStyles };
  delete rest[name];
  const tr = editor.state.tr;
  editor.state.doc.descendants((node, pos) => {
    if (node.type.name === 'table' && node.attrs.look === styleLook(name)) tr.setNodeMarkup(pos, null, { ...node.attrs, look: 'plain' });
    return true;
  });
  editor.view.dispatch(tr);
  layout({ tableStyles: rest });
}
let gridlines = false;
// ── Shapes, WordArt, icons and picture tools ──
const selectedPicture = () => (editor.isActive('image') ? editor.getAttributes('image') : null);
function needPicture(kind: 'picture' | 'shape' | 'any' = 'any') {
  const a = selectedPicture();
  if (!a) return void message('Select a picture or shape first.');
  if (kind === 'picture' && (a.shape || a.ink || a.graphic)) return void message('This is a shape or drawing, so it has no pixels to adjust. Use Format shape or Edit graphic instead.');
  if (kind === 'shape' && !a.shape) return void message('Select a shape, icon or WordArt first.');
  return a;
}
function insertArt(art: Art, svg: string) {
  // A selected picture or shape would be replaced by the insert, so go in just after it.
  const current = editor.state.selection;
  chain().insertContentAt('node' in current ? current.to : current.from, { type: 'image', attrs: artImage(art, svg) }).run();
  const { $from } = editor.state.selection;
  const before = $from.nodeBefore;
  if (before?.type.name === 'image') chain().setNodeSelection($from.pos - before.nodeSize).run();
}
function replaceArt(art: Art, svg: string) {
  const a = artImage(art, svg);
  chain().updateAttributes('image', { src: a.src, width: a.width, height: a.height, shape: art, ...(editor.getAttributes('image').alt === 'Picture' ? { alt: a.alt } : {}) }).run();
}
const artSvg = (art: Art) => (art.type === 'shape' ? shapeSvg(art) : art.type === 'wordart' ? wordArtSvg(art) : null);
function labelled(box: HTMLElement, label: string, input: HTMLElement) {
  const wrap = document.createElement('label');
  wrap.className = 'style-field';
  input.setAttribute('aria-label', label);
  wrap.append(label, input);
  box.append(wrap);
  return input;
}
const colorInput = (value: string) => Object.assign(document.createElement('input'), { type: 'color', value });
const numberInput = (value: number, min: number, max: number, step = 1) => Object.assign(document.createElement('input'), { type: 'number', value: String(value), min: String(min), max: String(max), step: String(step) });
function selectInput(options: readonly string[], value: string) {
  const s = document.createElement('select');
  options.forEach((o) => s.add(new Option(o, o)));
  s.value = value;
  return s;
}
function previewBox(box: HTMLElement) {
  const preview = document.createElement('div');
  preview.className = 'art-preview';
  box.append(preview);
  return (svg: string) => {
    const img = Object.assign(document.createElement('img'), { src: svgUri(svg), alt: 'Preview' });
    preview.replaceChildren(img);
  };
}
function shapeDialog(editing: ShapeSpec | null, kind: ShapeKind = 'Rectangle') {
  const box = modal(editing ? 'Format shape' : 'Insert shape');
  const start = editing ?? defaultShape(kind);
  const show = previewBox(box);
  const kindSel = labelled(box, 'Shape', selectInput(SHAPE_KINDS, start.kind)) as HTMLSelectElement;
  const w = labelled(box, 'Width (px)', numberInput(start.w, 16, 1200)) as HTMLInputElement;
  const h = labelled(box, 'Height (px)', numberInput(start.h, 8, 1200)) as HTMLInputElement;
  const fill = labelled(box, 'Fill', colorInput(start.fill || '#2f7fb5')) as HTMLInputElement;
  const noFill = labelled(box, 'No fill', Object.assign(document.createElement('input'), { type: 'checkbox', checked: !start.fill })) as HTMLInputElement;
  const fill2 = labelled(box, 'Gradient to', colorInput(start.fill2 || '#d9534f')) as HTMLInputElement;
  const useGradient = labelled(box, 'Use gradient', Object.assign(document.createElement('input'), { type: 'checkbox', checked: !!start.fill2 })) as HTMLInputElement;
  const stroke = labelled(box, 'Outline', colorInput(start.stroke || '#1b4965')) as HTMLInputElement;
  const strokeWidth = labelled(box, 'Outline width', numberInput(start.strokeWidth, 0, 24, 0.5)) as HTMLInputElement;
  const label = labelled(box, 'Text', Object.assign(document.createElement('textarea'), { value: start.text, rows: 2, maxLength: 240 })) as HTMLTextAreaElement;
  const textColor = labelled(box, 'Text colour', colorInput(start.textColor)) as HTMLInputElement;
  const fontSize = labelled(box, 'Text size', numberInput(start.fontSize, 8, 120)) as HTMLInputElement;
  const opacity = labelled(box, 'Opacity %', numberInput(start.opacity, 5, 100)) as HTMLInputElement;
  const read = (): ShapeSpec =>
    cleanArt({
      type: 'shape', kind: kindSel.value, w: w.value, h: h.value, fill: noFill.checked ? '' : fill.value, fill2: useGradient.checked && !noFill.checked ? fill2.value : '',
      stroke: stroke.value, strokeWidth: strokeWidth.value, text: label.value, textColor: textColor.value, fontSize: fontSize.value, opacity: opacity.value,
    }) as ShapeSpec;
  const refresh = () => show(shapeSvg(read()));
  box.addEventListener('input', refresh);
  box.addEventListener('change', refresh);
  button(box, editing ? 'Apply' : 'Insert shape', () => {
    const art = read();
    dialog.close();
    if (editing) replaceArt(art, shapeSvg(art));
    else insertArt(art, shapeSvg(art));
  });
  refresh();
}
function wordArtDialog(editing: WordArtSpec | null) {
  const box = modal(editing ? 'Format WordArt' : 'Insert WordArt');
  const start = editing ?? defaultWordArt();
  const show = previewBox(box);
  const label = labelled(box, 'Text', Object.assign(document.createElement('input'), { type: 'text', value: start.text, maxLength: 60 })) as HTMLInputElement;
  const style = labelled(box, 'Style', selectInput(WORDART_STYLES, start.style)) as HTMLSelectElement;
  const font = labelled(box, 'Font', selectInput(ART_FONTS, start.font)) as HTMLSelectElement;
  const color = labelled(box, 'Colour', colorInput(start.color)) as HTMLInputElement;
  const color2 = labelled(box, 'Second colour (gradient)', colorInput(start.color2)) as HTMLInputElement;
  const size = labelled(box, 'Size', numberInput(start.size, 16, 140)) as HTMLInputElement;
  const read = () => cleanArt({ type: 'wordart', text: label.value, style: style.value, font: font.value, color: color.value, color2: color2.value, size: size.value }) as WordArtSpec;
  const refresh = () => show(wordArtSvg(read()));
  box.addEventListener('input', refresh);
  box.addEventListener('change', refresh);
  button(box, editing ? 'Apply' : 'Insert WordArt', () => {
    const art = read();
    dialog.close();
    if (editing) replaceArt(art, wordArtSvg(art));
    else insertArt(art, wordArtSvg(art));
  });
  refresh();
  label.select();
}
async function iconDialog(editing: IconSpec | null = null) {
  const box = modal(editing ? 'Recolour icon' : 'Icons');
  box.append('Loading icons…');
  let all: Record<string, unknown>;
  try {
    // The full set is only fetched when this dialog opens.
    // @ts-expect-error lucide ships no type declarations for this file
    all = (await import('lucide/dist/esm/iconsAndAliases.js')) as Record<string, unknown>;
  } catch {
    return void box.replaceChildren('The icon library could not be loaded. Check your connection and try again.');
  }
  if (!dialog.open) return;
  box.replaceChildren();
  const names = Object.keys(all).filter((k) => /^[A-Z][A-Za-z0-9]*$/.test(k) && Array.isArray(all[k]));
  const search = Object.assign(document.createElement('input'), { type: 'search', placeholder: 'Search icons (star, arrow, user…)', value: editing?.name.replace(/Icon$/, '') ?? '' });
  search.setAttribute('aria-label', 'Search icons');
  const colour = labelled(box, 'Colour', colorInput(editing?.color ?? '#1b4965')) as HTMLInputElement;
  const weight = labelled(box, 'Line weight', numberInput(editing?.strokeWidth ?? 2, 0.5, 4, 0.5)) as HTMLInputElement;
  const size = labelled(box, 'Size (px)', numberInput(editing?.size ?? 96, 16, 512)) as HTMLInputElement;
  box.append(search);
  const grid = document.createElement('div');
  grid.className = 'icon-grid';
  box.append(grid);
  let chosen = editing?.name ?? '';
  const spec = (name: string) => cleanArt({ type: 'icon', name, color: colour.value, strokeWidth: weight.value, size: size.value }) as IconSpec;
  const pick = (name: string) => {
    const art = spec(name);
    const svg = iconSvg(all[name], art);
    if (!svg) return message('That icon could not be drawn.');
    dialog.close();
    if (editing) replaceArt(art, svg);
    else insertArt(art, svg);
  };
  const draw = () => {
    const q = search.value.trim().toLowerCase();
    const hits = names.filter((n) => !q || n.toLowerCase().includes(q)).slice(0, 120);
    grid.replaceChildren(
      ...hits.map((name) => {
        const b = Object.assign(document.createElement('button'), { type: 'button', title: name });
        b.setAttribute('aria-label', name);
        b.innerHTML = iconSvg(all[name], { type: 'icon', name, color: colour.value, strokeWidth: 2, size: 28 }) ?? '';
        b.onclick = () => pick(name);
        return b;
      }),
    );
    if (!hits.length) grid.textContent = 'No icons match “' + search.value + '”.';
  };
  search.oninput = draw;
  colour.oninput = draw;
  draw();
  if (editing && chosen) button(box, 'Apply to this icon', () => pick(chosen));
  search.focus();
}
const frameButtons: Record<string, string> = { none: 'No frame', Simple: 'Simple frame', Rounded: 'Rounded corners', Oval: 'Oval', Shadow: 'Drop shadow', Polaroid: 'Polaroid' };
function pictureBorder() {
  const a = needPicture();
  if (!a) return;
  const box = modal('Picture border');
  const color = labelled(box, 'Colour', colorInput(a.borderColor ?? '#283747')) as HTMLInputElement;
  const width = labelled(box, 'Width (pt)', numberInput(a.borderWidth ?? 1.5, 0.25, 12, 0.25)) as HTMLInputElement;
  const note = statusLine(box);
  button(box, 'Apply border', () => {
    const w = Number(width.value);
    if (!Number.isFinite(w) || w < 0.25 || w > 12) return void (note.textContent = 'Width must be from 0.25 to 12 points.');
    dialog.close();
    chain().updateAttributes('image', { borderColor: color.value, borderWidth: w }).run();
  });
  button(box, 'Remove border', () => {
    dialog.close();
    chain().updateAttributes('image', { borderColor: null, borderWidth: null }).run();
  });
}
function rotateBy(delta: number) {
  const a = needPicture();
  if (a) chain().updateAttributes('image', { rotation: normalAngle((a.rotation ?? 0) + delta) }).run();
}
function rotationDialog() {
  const a = needPicture();
  if (a) numberDialog('Rotation', 'Angle in degrees (−180 to 180)', a.rotation ?? 0, -180, 180, (n) => (chain().updateAttributes('image', { rotation: normalAngle(n) }).run(), null));
}
async function bakePicture(label: string, options: Bake, after?: (before: string, now: string) => string) {
  const a = needPicture('picture');
  if (!a) return;
  try {
    const src = await bakeImage(a.src, options);
    chain().updateAttributes('image', { src, original: a.original || a.src, height: null }).run();
    if (after) message(after(a.src, src));
  } catch {
    message(label + ' failed: this picture could not be processed.');
  }
}
function transparencyDialog() {
  if (needPicture('picture')) numberDialog('Transparency', 'Transparency % (0 = solid, 90 = almost invisible)', 30, 0, 90, (n) => (void bakePicture('Transparency', { alpha: 1 - n / 100 }), null));
}
function keyColorDialog() {
  const a = needPicture('picture');
  if (!a) return;
  const box = modal('Make a colour transparent');
  const color = labelled(box, 'Colour to remove', colorInput('#ffffff')) as HTMLInputElement;
  const tol = labelled(box, 'Tolerance (0–128)', numberInput(24, 0, 128)) as HTMLInputElement;
  button(box, 'Apply', () => {
    dialog.close();
    void bakePicture('Make colour transparent', { key: { color: color.value, tolerance: clampNumber(tol.value, 0, 128, 24) } });
  });
}
function changePicture() {
  const a = needPicture('picture');
  if (!a) return;
  const input = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/png,image/jpeg,image/webp,image/gif' });
  input.onchange = async () => {
    const file = input.files?.[0];
    if (!file) return;
    try {
      const src = await readPicture(file);
      chain().updateAttributes('image', { src, original: null, height: null }).run();
    } catch (error) {
      message(error instanceof Error ? error.message : 'That picture could not be read.');
    }
  };
  input.click();
}
function compressPictures() {
  const a = needPicture('picture');
  if (!a) return;
  void bakePicture('Compress', { maxSide: 1280, ...(String(a.src).startsWith('data:image/jpeg') ? { jpeg: 0.8 } : {}) }, (before, now) => {
    const kb = (s: string) => Math.round((s.length * 0.75) / 1024);
    return kb(now) < kb(before) ? 'Picture reduced from ' + kb(before) + ' KB to ' + kb(now) + ' KB.' : 'This picture is already small; it was left about the same size.';
  });
}
function formatArt() {
  const a = needPicture('shape');
  if (!a) return;
  const art = cleanArt(a.shape);
  if (art?.type === 'shape') shapeDialog(art);
  else if (art?.type === 'wordart') wordArtDialog(art);
  else if (art?.type === 'icon') void iconDialog(art);
}
// ── Right-click menu ──
function contextInfo(): ContextInfo {
  const sel = editor.state.selection;
  const image = editor.isActive('image') ? editor.getAttributes('image') : null;
  const art = image ? cleanArt(image.shape) : null;
  const cells = sel as unknown as { $anchorCell?: { pos: number }; $headCell?: { pos: number } };
  return {
    selection: !sel.empty && !image,
    link: editor.isActive('link') ? String(editor.getAttributes('link').href ?? '') : null,
    marks: { bold: editor.isActive('bold'), italic: editor.isActive('italic'), underline: editor.isActive('underline'), strike: editor.isActive('strike') },
    list: editor.isActive('taskList') ? 'task' : editor.isActive('orderedList') ? 'ordered' : editor.isActive('bulletList') ? 'bullet' : null,
    style: style.value,
    styles: Array.from(style.options).map((o) => o.value),
    codeBlock: editor.isActive('codeBlock'),
    table: editor.isActive('table') ? { multiple: !!cells.$anchorCell && cells.$anchorCell.pos !== cells.$headCell?.pos, header: editor.isActive('tableHeader') } : null,
    picture: image ? { shape: !!art, icon: art?.type === 'icon', changed: !!image.original, wrap: image.wrap ?? 'inline' } : null,
    canPasteFormat: !!copiedMarks,
  };
}
function contextHandlers(id: string): (() => unknown) | undefined {
  const [kind, arg] = id.split(/:(.*)/);
  const focus = () => editor.commands.focus();
  const known: Record<string, () => unknown> = {
    rowAbove: () => chain().addRowBefore().run(),
    rowBelow: () => chain().addRowAfter().run(),
    colLeft: () => chain().addColumnBefore().run(),
    colRight: () => chain().addColumnAfter().run(),
    deleteRow: () => chain().deleteRow().run(),
    deleteColumn: () => chain().deleteColumn().run(),
    deleteTable: () => chain().deleteTable().run(),
    mergeCells: () => chain().mergeCells().run(),
    splitCell: () => chain().splitCell().run(),
    selectCell: () => selectTablePart(editor, 'cell'),
    selectRow: () => selectTablePart(editor, 'row'),
    selectColumn: () => selectTablePart(editor, 'column'),
    selectTable: () => {
      const t = findTable(editor);
      if (t) chain().setNodeSelection(t.pos).run();
    },
    cellTop: () => chain().setCellAttribute('vertical', 'top').run(),
    cellMiddle: () => chain().setCellAttribute('vertical', 'middle').run(),
    cellBottom: () => chain().setCellAttribute('vertical', 'bottom').run(),
    fitWindow: () => autoFit('window'),
    fitContents: () => autoFit('contents'),
    fitFixed: () => autoFit('fixed'),
    distributeRows: () => distribute('rows'),
    distributeColumns: () => distribute('columns'),
    headerRow: () => chain().toggleHeaderRow().run(),
    splitTable: () => {
      const err = splitTable(editor);
      if (err) message(err);
    },
    tableProps: cellMarginsDialog,
    borderPainter,
    cut: () => (focus(), document.execCommand('cut')),
    copy: () => (focus(), document.execCommand('copy')),
    paste: () => pasteAs('source'),
    pasteMerge: () => pasteAs('merge'),
    pastePlain: () => pasteAs('plain'),
    selectAll: () => chain().selectAll().run(),
    openLink: () => {
      const href = String(editor.getAttributes('link').href ?? '');
      if (/^(https?:\/\/|mailto:)/i.test(href)) open(href, '_blank', 'noopener');
    },
    editLink: link,
    link,
    copyLink: () => void navigator.clipboard?.writeText(String(editor.getAttributes('link').href ?? '')),
    removeLink: () => chain().extendMarkRange('link').unsetLink().run(),
    gotoBookmark: () => document.getElementById(String(editor.getAttributes('link').href ?? '').slice(1))?.scrollIntoView({ block: 'center', behavior: 'smooth' }),
    adjustPicture: adjustments,
    changePicture,
    resetPicture: () => {
      const a = editor.getAttributes('image');
      if (a.original) chain().updateAttributes('image', { src: a.original, original: null }).run();
    },
    formatShape: formatArt,
    editShapeText: () => {
      const a = needPicture('shape');
      const art = a && cleanArt(a.shape);
      if (art && art.type !== 'icon') textInput('Shape text', (t) => artPatch(() => ({ text: t })), art.text);
    },
    rotateLeft: () => rotateBy(-90),
    rotateRight: () => rotateBy(90),
    flipH: () => chain().updateAttributes('image', { flipH: !editor.getAttributes('image').flipH }).run(),
    flipV: () => chain().updateAttributes('image', { flipV: !editor.getAttributes('image').flipV }).run(),
    rotation: rotationDialog,
    pictureBorder,
    altText: editAltText,
    deletePicture: () => chain().deleteSelection().run(),
    bold: () => chain().toggleBold().run(),
    italic: () => chain().toggleItalic().run(),
    underline: () => chain().toggleUnderline().run(),
    strike: () => chain().toggleStrike().run(),
    clearFormat: () => chain().unsetAllMarks().run(),
    copyFormat: copyFormatting,
    pasteFormat: pasteFormatting,
    paragraph: () => formatDialog(editor, modal('Paragraph settings'), () => dialog.close(), true),
    bullets: () => chain().toggleBulletList().run(),
    numbering: () => chain().toggleOrderedList().run(),
    checklist: () => chain().toggleTaskList().run(),
    indent: () => listOrIndent(1),
    outdent: () => listOrIndent(-1),
    restart: () => restartNumbering(editor) || message('Put the cursor in a numbered list first.'),
    bookmark: bookmarkDialog,
    comment: annotate,
    copyMarkdown,
    copyCode: () => void navigator.clipboard?.writeText(editor.state.selection.$from.parent.textContent),
    insertTable: table,
    insertPicture: image,
    insertEmoji: emojiPicker,
    insertDate: () => write(new Date().toLocaleDateString(region())),
    pageBreak,
    rule: () => chain().setHorizontalRule().run(),
  };
  if (known[id]) return known[id];
  if (kind === 'recolor' && arg in RECOLORS) return () => void bakePicture('Recolour', { filter: RECOLORS[arg] });
  if (kind === 'crop' && arg in CROP_RATIOS) return () => void bakePicture('Crop', { ratio: CROP_RATIOS[arg] });
  if (kind === 'wrap') return () => chain().updateAttributes('image', { wrap: arg }).run();
  if (kind === 'frame') return () => chain().updateAttributes('image', { frame: arg }).run();
  if (kind === 'style') return () => setStyle(arg);
  return undefined;
}
function showContext(x: number, y: number) {
  openContextMenu(contextItems(contextInfo()), { x, y }, (id) => contextHandlers(id)?.(), () => editor.commands.focus());
}
/** Right-clicking moves the cursor first (unless it is inside the selection), as Word does. */
function contextAt(view: EditorView, event: MouseEvent) {
  const picture = (event.target as HTMLElement).closest?.('img');
  if (picture) {
    const pos = view.posAtDOM(picture, 0);
    if (editor.state.selection.from !== pos || editor.state.selection.empty) chain().setNodeSelection(pos).run();
    return;
  }
  // Clicking inside a block of selected table cells keeps that selection (so Merge cells stays on offer).
  if ((event.target as HTMLElement).closest?.('.selectedCell')) return;
  const hit = view.posAtCoords({ left: event.clientX, top: event.clientY });
  const { from, to } = editor.state.selection;
  if (hit && (from === to || hit.pos < from || hit.pos > to)) editor.commands.setTextSelection(hit.pos);
}
// ── Equation tab and outline tools ──
const equationAttrs = () => (editor.isActive('formula') ? editor.getAttributes('formula') : null);
function patchEquation(patch: Record<string, unknown>) {
  if (!equationAttrs()) return void message('Select an equation first.');
  // Changing an attribute rebuilds the equation, so put the selection back on it to keep the Equation tab open.
  const at = editor.state.selection.from;
  chain().updateAttributes('formula', patch).setNodeSelection(at).run();
}
function convertEquation(how: (s: string) => string) {
  const a = equationAttrs();
  if (!a) return void message('Select an equation first.');
  patchEquation({ source: how(String(a.source ?? '')) });
}
async function structureGallery(group: string) {
  const box = modal(group);
  const grid = document.createElement('div');
  grid.className = 'structure-grid';
  box.append(grid);
  const { default: katex } = await import('katex');
  await import('katex/dist/katex.min.css');
  for (const s of STRUCTURES[group]) {
    const b = Object.assign(document.createElement('button'), { type: 'button', title: s.name });
    b.setAttribute('aria-label', s.name);
    try {
      katex.render(s.latex, b, { throwOnError: true, trust: false, displayMode: false });
    } catch {
      b.textContent = s.name;
    }
    b.onclick = () => {
      dialog.close();
      const a = equationAttrs();
      if (a) patchEquation({ source: a.source ? a.source + ' ' + s.latex : s.latex });
      else chain().insertContent({ type: 'formula', attrs: { source: s.latex, display: false } }).run();
    };
    grid.append(b);
  }
}
function equationCommands() {
  const box = modal('Structure commands');
  const table = document.createElement('table');
  table.className = 'command-table';
  for (const [cmd, what] of COMMANDS) {
    const tr = table.insertRow();
    tr.insertCell().append(Object.assign(document.createElement('code'), { textContent: cmd }));
    tr.insertCell().textContent = what;
  }
  box.append(table);
}
function outlineActive() {
  return showLevel(editor) > 0 || article.dataset.firstLine === 'true' || article.dataset.outlinePlain === 'true';
}
function closeOutline() {
  setShowLevel(editor, 0);
  setCollapsed(editor, false, true);
  setFirstLineOnly(article, false);
  article.dataset.outlinePlain = '';
  selectTab('Home');
}
const goalKey = 'cf-writer-word-goal';
function wordGoal(): number {
  try {
    return Math.max(0, Number(localStorage.getItem(goalKey)) || 0);
  } catch {
    return 0;
  }
}
function setWordGoal() {
  const box = modal('Word goal');
  const input = Object.assign(document.createElement('input'), { type: 'number', min: '0', max: '1000000', value: String(wordGoal() || 500) });
  input.setAttribute('aria-label', 'Words to write');
  box.append('Words to write (0 for no goal)', input);
  button(box, 'Set goal', () => {
    try {
      localStorage.setItem(goalKey, String(Math.max(0, Math.floor(Number(input.value)) || 0)));
    } catch {
      /* The goal only lasts for this visit when storage is blocked. */
    }
    dialog.close();
    update();
  });
  input.select();
}
actions.set('Review / Word goal', setWordGoal);
function insertText(text: string) {
  chain().insertContent(text).run();
}
function emojiPicker() {
  const box = modal('Emoji');
  for (const [name, list] of EMOJI) {
    box.append(Object.assign(document.createElement('h3'), { textContent: name }));
    const grid = document.createElement('div');
    grid.className = 'emoji-grid';
    for (const e of list)
      button(grid, e, () => {
        dialog.close();
        insertText(e);
      });
    box.append(grid);
  }
}
async function qrCode() {
  const box = modal('QR code');
  const input = Object.assign(document.createElement('input'), { type: 'text', maxLength: 1000, value: selection() });
  input.setAttribute('aria-label', 'Text or link');
  input.placeholder = 'Text or link';
  const note = document.createElement('p');
  note.setAttribute('role', 'status');
  box.append(input, note);
  button(box, 'Insert', async () => {
    const value = input.value.trim();
    if (!value) return void (note.textContent = 'Type the text or link the QR code should hold.');
    try {
      const src = await qrDataUrl(value, 360);
      dialog.close();
      chain().insertContent({ type: 'image', attrs: { src, alt: 'QR code: ' + value.slice(0, 80) } }).run();
    } catch {
      note.textContent = 'That is too much text for a QR code.';
    }
  });
  input.focus();
}
function copyMarkdown() {
  const { from, to } = editor.state.selection;
  const slice = from === to ? editor.getHTML() : editor.view.serializeForClipboard(editor.state.selection.content()).dom.innerHTML;
  const md = htmlToMarkdown(slice);
  navigator.clipboard
    .writeText(md)
    .then(() => (status.textContent = 'Copied as Markdown'))
    .catch(() => message('Your browser blocked clipboard access. Select the text and copy it yourself.'));
}
async function pasteMarkdown() {
  try {
    const text = await navigator.clipboard.readText();
    if (!text.trim()) return message('The clipboard is empty.');
    chain().insertContent(clean(markdownToHtml(text))).run();
  } catch {
    const box = modal('Paste Markdown');
    const area = Object.assign(document.createElement('textarea'), { rows: 10 });
    area.setAttribute('aria-label', 'Markdown');
    area.placeholder = 'Paste Markdown here';
    box.append(area);
    button(box, 'Insert', () => {
      dialog.close();
      chain().insertContent(clean(markdownToHtml(area.value))).run();
    });
    area.focus();
  }
}
function quickInsert(typed: boolean) {
  const box = modal('Quick insert');
  const items: [string, () => unknown][] = [
    ['Today’s date', () => insertText(new Date().toLocaleDateString(undefined, { dateStyle: 'long' }))],
    ['Checklist', () => chain().toggleTaskList().run()],
    ['Heading 1', () => chain().setHeading({ level: 1 }).run()],
    ['Heading 2', () => chain().setHeading({ level: 2 }).run()],
    ['Bulleted list', () => chain().toggleBulletList().run()],
    ['Numbered list', () => chain().toggleOrderedList().run()],
    ['Table (3 × 3)', () => chain().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()],
    ['Code block', () => chain().toggleCodeBlock().run()],
    ['Divider', () => chain().setHorizontalRule().run()],
    ['Page break', () => pageBreak()],
    ['Emoji…', emojiPicker],
    ['QR code…', qrCode],
  ];
  const grid = document.createElement('div');
  grid.className = 'emoji-grid quick';
  for (const [name, run] of items)
    button(grid, name, () => {
      dialog.close();
      if (typed) {
        const { from } = editor.state.selection;
        if (editor.state.doc.textBetween(Math.max(0, from - 1), from) === '@') editor.chain().focus().deleteRange({ from: from - 1, to: from }).run();
      }
      run();
    });
  box.append(grid);
}

function shortcuts() {
  const box = modal('Keyboard shortcuts');
  const mod = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl';
  const keys = {
    'Save locally': 'S',
    Undo: 'Z',
    Redo: 'Shift + Z',
    'Paste without formatting': 'Shift + V',
    'Copy formatting': 'Alt + C',
    'Paste formatting': 'Alt + V',
    Bold: 'B',
    Italic: 'I',
    Underline: 'U',
    Find: 'F',
    'Next match': 'G',
    'Previous match': 'Shift + G',
    'Word count': 'Shift + C',
    Comment: 'Alt + M',
    'Keyboard shortcuts': '/',
  };
  const input = document.createElement('input');
  input.type = 'search';
  input.placeholder = 'Filter shortcuts';
  input.setAttribute('aria-label', input.placeholder);
  const list = document.createElement('dl');
  list.className = 'file-properties';
  box.append(input, list);
  function render() {
    list.replaceChildren();
    for (const [name, key] of Object.entries(keys)) {
      if (!(name + ' ' + key).toLowerCase().includes(input.value.toLowerCase())) continue;
      list.append(
        Object.assign(document.createElement('dt'), { textContent: name }),
        Object.assign(document.createElement('dd'), { textContent: mod + ' + ' + key }),
      );
    }
    if (!list.children.length) list.textContent = 'No matching shortcuts.';
  }
  input.oninput = render;
  render();
  input.focus();
}
function info() {
  const box = modal('Document info');
  const text = editor.getText().trim();
  const data = [
    ['Document', title.value],
    ['Saved', revision ? 'On this device' : 'New draft'],
    ['Current tab', sections.names[sections.index]],
    ['Words', String(text ? text.split(/\s+/u).length : 0)],
    ['Characters', String(text.length)],
    ['Comments', String(comments(editor).size)],
    ['Pending changes', String(edits(editor).size)],
    ['Layout', page.pageless ? 'Pageless' : page.paper + ' · ' + (page.landscape ? 'Landscape' : 'Portrait')],
  ];
  const details = document.createElement('dl');
  details.className = 'file-properties';
  for (const [term, value] of data)
    details.append(
      Object.assign(document.createElement('dt'), { textContent: term }),
      Object.assign(document.createElement('dd'), { textContent: value }),
    );
  box.append(details);
  fileAction(box, 'Rename document', PencilLine, () => documentName(false));
  fileAction(box, 'Inspect current tab', FileSearch, inspectDocument);
  fileAction(box, 'Check accessibility', Accessibility, checkAccessibility);
}
formatCommands((name, paragraph, key, value) => {
  const title = paragraph ? 'Paragraph settings' : 'Font effects';
  actions.set('Home / ' + title + ' / ' + name, () =>
    formatDialog(editor, modal(title), () => dialog.close(), paragraph, key, value),
  );
});
function commandSearch() {
  const box = modal('Search commands and help');
  const input = document.createElement('input'),
    results = document.createElement('div');
  input.type = 'search';
  input.placeholder = 'Find a tool';
  box.append(input, results);
  function render() {
    results.replaceChildren();
    for (const [name, act] of actions)
      if (name.toLowerCase().includes(input.value.toLowerCase()))
        button(results, name, () => {
          dialog.close();
          act();
        });
    if (!results.children.length) results.textContent = 'No matching tools.';
  }
  input.oninput = render;
  input.onkeydown = (e) => {
    if (e.key === 'Enter') results.querySelector('button')?.click();
  };
  render();
  input.focus();
}
// Compare document content independently of the current tab, caret, zoom and automatic recovery writes.
let checkpoint: { name: string; items: Sections['items']; page: typeof page };
function rememberDocument() {
  checkpoint = { name: title.value, items: sections.snapshot(editor).items, page: structuredClone(page) };
}
function hasEdits() {
  // Navigation can happen while the ribbon and first document are initialising.
  if (!checkpoint) return dirty;
  if (title.value !== checkpoint.name || JSON.stringify(page) !== JSON.stringify(checkpoint.page)) return true;
  const items = sections.snapshot(editor).items;
  return (
    items.length !== checkpoint.items.length ||
    items.some((item, i) => {
      const original = checkpoint.items[i];
      return (
        item.name !== original.name ||
        (item.body !== original.body && JSON.stringify(item.body) !== JSON.stringify(original.body))
      );
    })
  );
}
async function saveNow() {
  if (!revision) changed();
  if (!(await save()) || dirty) return false;
  rememberDocument();
  return true;
}
const leave = el<HTMLDialogElement>('leaveWriter');
window.addEventListener('cf-before-switch', (event) => {
  if (window.parent === window) return;
  if (leave.open) {
    event.preventDefault();
    return;
  }
  const proceed = () => {
    disconnect();
    (event as CustomEvent<{ proceed: () => void }>).detail.proceed();
  };
  if (!hasEdits()) {
    if (dirty || status.textContent === 'Saving…') {
      event.preventDefault();
      void save().then((saved) => {
        if (saved && !dirty) proceed();
        else message('Unable to save. Export a copy before switching.');
      });
    } else disconnect();
    return;
  }
  event.preventDefault();
  const name = el<HTMLInputElement>('leaveName'),
    keep = el<HTMLButtonElement>('keepDraft'),
    saveButton = el<HTMLButtonElement>('saveAndLeave'),
    cancel = el<HTMLButtonElement>('stay'),
    note = el('leaveStatus');
  const stored = revision > 0 && !dirty && status.textContent !== 'Saving…';
  note.textContent = stored
    ? 'Your edits are already saved on this device. Keep the draft or save it with a new name.'
    : 'Save this document on this device before switching workspaces.';
  name.value = title.value;
  keep.hidden = !stored;
  keep.disabled = cancel.disabled = saveButton.disabled = name.disabled = false;
  name.oninput = () => {
    keep.disabled = name.value !== title.value;
  };
  let saving = false;
  leave.oncancel = (e) => {
    if (saving) e.preventDefault();
  };
  cancel.onclick = () => leave.close();
  keep.onclick = () => {
    if (!stored || dirty || name.value !== title.value) return;
    rememberDocument();
    leave.close();
    proceed();
  };
  saveButton.onclick = async () => {
    if (!name.value.trim()) {
      name.focus();
      return;
    }
    saving = true;
    keep.disabled = cancel.disabled = saveButton.disabled = name.disabled = true;
    if (title.value !== name.value.trim()) {
      title.value = name.value.trim();
      changed();
    }
    note.textContent = 'Saving…';
    if (await saveNow()) {
      leave.close();
      proceed();
      return;
    }
    saving = false;
    note.textContent = 'Could not save. Cancel to stay in Writer and export a copy, or try again.';
    keep.hidden = true;
    cancel.disabled = saveButton.disabled = name.disabled = false;
  };
  name.onkeydown = (e) => {
    if (e.key === 'Enter' && !e.isComposing) {
      e.preventDefault();
      saveButton.click();
    }
  };
  leave.showModal();
  name.select();
});

function railItem(name: string, icon: typeof Bold, act: () => unknown) {
  actions.set('File / ' + name, act);

  const b = button(rail, name, act, icon);
  if (name === 'Home') b.setAttribute('aria-current', 'page');
  if (name === 'Settings') b.className = 'file-settings';
  b.append(name);
}
function railGroup(text: string) {
  const label = document.createElement('div');
  label.className = 'file-group';
  label.textContent = text;
  rail.append(label);
}
button(rail, 'Back to document', returnToEditor, ChevronLeft).append('Back to document');
railGroup('DOCUMENT');
railItem('Home', House, library);
railItem('New', FilePlus, () => switchTo());
railItem('Open', FolderOpen, () => el('open').click());
railItem('Info', Info, info);
railItem('Version history', History, versions);
railGroup('SAVE & EXPORT');
railItem('Save', Save, async () => {
  if ((await saveNow()) && !dirty) returnToEditor();
  else message('Unable to save on this device. Use Export to download your changes.');
});
railItem('Save as', SaveAll, () => documentName(true));
railItem('Export', Download, () => {
  const box = modal('Export');
  for (const [name, act] of Object.entries(downloads)) {
    if (name.startsWith('Protected') || name.startsWith('Print')) continue;
    fileAction(box, name, Download, act);
  }
  fileAction(box, 'Save current tab as PDF', Printer, printDocument);
});
function printDocument() {
  returnToEditor();
  window.print();
}
railItem('Print / PDF', Printer, printDocument);
function applyPreferences(next: Preferences) {
  const old = prefs;
  prefs = next;
  theme(hostTheme);
  document.body.dataset.motion = prefs.motion;
  document.body.classList.toggle('print-backgrounds', prefs.backgrounds);
  document.body.style.setProperty('--interface-size', String(parseInt(prefs.scale) / 100 || 1));
  article.classList.toggle('marks', prefs.marks);
  article.classList.toggle('grid', prefs.grid);
  article.classList.toggle('dark-paper', prefs.darkPage);
  article.dataset.paper = prefs.paper;
  article.dataset.numerals = prefs.numerals;
  el('ruler').hidden = !prefs.ruler;
  el('vertical-ruler').hidden = !prefs.vertical;
  horizontalButton.setAttribute('aria-pressed', String(prefs.ruler));
  verticalButton.setAttribute('aria-pressed', String(prefs.vertical));
  refreshRuler.units(prefs.units === 'Inches');
  autosave.checked = prefs.autosave;
  if (!prefs.autosave) clearTimeout(timer);
  else if (dirty && prefs !== old) void save();
  defaultPage.paper = prefs.defaultPaper;
  defaultPage.pageless = prefs.defaultView === 'Pageless';
  editor.view.dom.spellcheck = prefs.spelling;
  editor.view.dom.lang = prefs.language === 'Automatic' ? navigator.language : prefs.language;
  if (old.zoom !== prefs.zoom) zoom(parseInt(prefs.zoom));
  if ((old.recent !== prefs.recent || old.region !== prefs.region) && !backstage.hidden) void library();
  sync();
  update();
}
async function options(initial = 'General') {
  const box = modal('Options');
  try {
    const { settingsPanel } = await import('./writer-settings');
    if (dialog.open && dialog.querySelector('h2')?.textContent === 'Options')
      settingsPanel(
        box,
        {
          ...prefs,
          autosave: autosave.checked,
          spelling: editor.view.dom.spellcheck,
          ruler: !el('ruler').hidden,
          vertical: !el('vertical-ruler').hidden,
          marks: article.classList.contains('marks'),
          grid: article.classList.contains('grid'),
          units: refreshRuler.isInches() ? 'Inches' : 'Centimeters',
        },
        (next) => {
          applyPreferences(next);
          return writePreferences(next);
        },
        initial,
      );
  } catch {
    box.textContent = 'Options could not load. Close and try again.';
  }
}
railItem('Settings', Settings, options);
actions.set('File / Options', options);
actions.set('File / Share', collaborate);
actions.set('File / All drafts', () => library(true));
actions.set('File / Rename', () => documentName(false));
actions.set('File / Protected copy', protect);
actions.set('File / Personal templates', myTemplates);
actions.set('File / Inspect document', inspectDocument);
function inspectDocument() {
  const box = modal('Inspect document');
  box.append(comments(editor).size + ' comments · ' + edits(editor).size + ' pending changes');
  showAccessibility(box);
}
function showAccessibility(box: HTMLElement) {
  const issues = accessibilityIssues(editor);
  const summary = document.createElement('p');
  summary.textContent = issues.length
    ? 'Select an issue to locate it in the current tab.'
    : 'No issues found in the checks for headings, pictures, links, tables and form fields.';
  box.append(summary);
  for (const issue of issues)
    button(box, issue.label, () => {
      dialog.close();
      returnToEditor();
      const node = editor.state.doc.nodeAt(issue.from);
      if (issue.image || node?.type.name === 'formField') chain().setNodeSelection(issue.from).scrollIntoView().run();
      else if (node?.type.name === 'table')
        chain()
          .setTextSelection(issue.from + 4)
          .scrollIntoView()
          .run();
      else chain().setTextSelection({ from: issue.from, to: issue.to }).scrollIntoView().run();
    });
}
function checkAccessibility() {
  showAccessibility(modal('Check accessibility'));
}
actions.set('File / Check accessibility', checkAccessibility);
actions.set('Tools / AutoCorrect options', () => options('Proofing'));
button(nav, 'File', library);
el('lookup').prepend(createElement(Search));
el('lookup').onclick = commandSearch;
const quick = el('quick');
button(quick, 'Save locally', saveNow, Save);
button(quick, 'Undo', () => chain().undo().run(), Undo2);
button(quick, 'Redo', () => chain().redo().run(), Redo2);
button(quick, 'Print', () => window.print(), Printer);
actions.set('Quick access / Undo', () => chain().undo().run());
actions.set('Quick access / Redo', () => chain().redo().run());
actions.set('Quick access / AutoSave', () => autosave.click());
for (const [name, run] of Object.entries(downloads)) actions.set('File / Export / ' + name, run);
el('collapse').append(createElement(ChevronUp));
for (const [id, svg] of [
  ['prev', ArrowUp],
  ['next', ArrowDown],
  ['dismiss', X],
  ['closeNotes', X],
] as const)
  el(id).replaceChildren(createElement(svg));
el('collapse').onclick = () => {
  bar.hidden = !bar.hidden;
  el('collapse').setAttribute('aria-label', bar.hidden ? 'Expand ribbon' : 'Collapse ribbon');
  el('collapse').replaceChildren(createElement(bar.hidden ? ChevronDown : ChevronUp));
};
autosave.onchange = () => {
  if (!autosave.checked) clearTimeout(timer);
  else void save();
};
mode.onchange = () => {
  editor.setEditable(mode.value !== 'Viewing', false);
  const reading = mode.value === 'Viewing';
  bar.inert = reading;
  article
    .querySelectorAll<HTMLInputElement>('.writer-field input,.writer-field select')
    .forEach((field) => (field.disabled = reading));
  for (const id of ['quick', 'lookup', 'addNote', 'replace', 'all', 'notes']) el(id).inert = reading;
  title.readOnly = reading;
  refreshRuler();
  renderTabs();
  update();
  editor.commands.focus();
};
const clear = () => chain().unsetAllMarks().clearNodes().run();
tab('Home');
section('Clipboard');
async function pasteAs(kind: 'source' | 'merge' | 'plain') {
  const target = editor;
  const state = target.state;
  try {
    let html = '',
      text = '';
    if (kind !== 'plain' && navigator.clipboard.read) {
      const [item] = await navigator.clipboard.read();
      if (item?.types.includes('text/html')) html = await (await item.getType('text/html')).text();
      if (item?.types.includes('text/plain')) text = await (await item.getType('text/plain')).text();
    } else text = await navigator.clipboard.readText();
    if (
      target !== editor ||
      !editor.isEditable ||
      !editor.state.doc.eq(state.doc) ||
      !editor.state.selection.eq(state.selection)
    )
      return;
    editor.view.focus();
    if (html) {
      const safe = clean(html);
      if (safe && editor.view.pasteHTML(kind === 'merge' ? mergeClipboardHTML(safe) : safe)) return;
    }
    if (text) editor.view.pasteText(text);
    else message('Copy text or formatted content first.');
  } catch {
    message('Clipboard access is unavailable. Use Ctrl or ⌘ + V to paste, or add Shift for plain text.');
  }
}
big('Paste', Clipboard, () => pasteAs('source'));
const snippets: string[] = [];
function clipboardPane() {
  const box = modal('Clipboard pane');
  const note = document.createElement('p');
  note.textContent = 'Keep up to 12 plain text selections while this document is open. Choose one to paste it.';
  box.append(note);
  const selected = selection();
  const add = button(box, 'Add selected text', () => {
    snippets.unshift(selected);
    snippets.splice(12);
    clipboardPane();
  });
  add.disabled = !selected || snippets.includes(selected);
  if (!snippets.length) return;
  button(box, 'Clear all', () => {
    snippets.length = 0;
    clipboardPane();
  });
  snippets.forEach((text, i) => {
    const item = document.createElement('div');
    item.className = 'template-entry';
    box.append(item);
    button(item, text.slice(0, 90), () => {
      dialog.close();
      editor.view.focus();
      editor.view.pasteText(text);
    });
    button(
      item,
      'Remove item ' + (i + 1),
      () => {
        snippets.splice(i, 1);
        clipboardPane();
      },
      Trash2,
    );
  });
}
const pasteOptions = {
  'Clipboard pane': clipboardPane,
  'Keep source formatting': () => pasteAs('source'),
  'Merge formatting': () => pasteAs('merge'),
  'Keep text only': () => pasteAs('plain'),
  'Copy formatting': copyFormatting,
  'Paste formatting': pasteFormatting,
};
const pasteMenu = tool('Paste special', ChevronDown, () => menu(pasteMenu, pasteOptions));
pasteMenu.setAttribute('aria-haspopup', 'menu');
for (const [name, run] of Object.entries(pasteOptions)) actions.set('Home / ' + name, run);
const clip = document.createElement('div');
row.append(clip);
row = clip;
small('Cut', Scissors, () => {
  editor.commands.focus();
  document.execCommand('cut');
});
small('Copy', Copy, () => {
  editor.commands.focus();
  document.execCommand('copy');
});
let copiedMarks: ReturnType<typeof readFormat> | undefined;
function copyFormatting() {
  copiedMarks = readFormat(editor);
  painter.setAttribute('aria-pressed', 'true');
}
function pasteFormatting() {
  if (!copiedMarks) return message('Copy formatting first.');
  applyFormat(editor, copiedMarks);
  editor.commands.focus();
  copiedMarks = undefined;
  painter.setAttribute('aria-pressed', 'false');
}
const painter = small('Format', Paintbrush, () => (copiedMarks ? pasteFormatting() : copyFormatting()));
painter.title = 'Format painter · Copy formatting, select text, then apply';
actions.set('Home / Format painter', () => painter.click());
section('Font');
const font = choice(
  'Font',
  [
    'Inter',
    'Arial',
    'Georgia',
    'Times New Roman',
    'Verdana',
    'Courier New',
    'Plex',
    'Trebuchet MS',
    'Palatino',
    'Tahoma',
    'Helvetica',
    'Garamond',
  ],
  (v) => chain().setFontFamily(v).run(),
);
const sizes = ['8', '9', '10', '11', '12', '14', '16', '18', '20', '24', '28', '32', '36', '48', '64', '72'];
const size = choice('Font size (pt)', sizes, (v) =>
  chain()
    .setFontSize(v + 'pt')
    .run(),
);
function resizeFont(by: number) {
  chain()
    .setFontSize(sizes[Math.max(0, Math.min(sizes.length - 1, size.selectedIndex + by))] + 'pt')
    .run();
}
tool('Increase font size', AArrowUp, () => resizeFont(1));
tool('Decrease font size', AArrowDown, () => resizeFont(-1));
const casing = tool('Change case', CaseSensitive, () =>
  menu(casing, {
    UPPERCASE: () => caseText((s) => s.toUpperCase()),
    lowercase: () => caseText((s) => s.toLowerCase()),
    'Title Case': () => caseText((s) => s.replace(/\b\w/g, (x) => x.toUpperCase())),
  }),
);
tool('Clear formatting', RemoveFormatting, clear);
line();
for (const [name, svg] of [
  ['Bold', Bold],
  ['Italic', Italic],
  ['Underline', Underline],
  ['Strike', Strikethrough],
] as const) {
  tool(
    name === 'Strike' ? 'Strikethrough' : name,
    svg,
    () => chain().toggleMark(name.toLowerCase()).run(),
    () => editor.isActive(name.toLowerCase()),
  );
}
for (const [position, svg] of [
  ['sub', Subscript],
  ['sup', Superscript],
] as const)
  tool(
    position === 'sub' ? 'Subscript' : 'Superscript',
    svg,
    () => chain().toggleMark('script', { position }).run(),
    () => editor.isActive('script', { position }),
  );
tool(
  'Highlight',
  Highlighter,
  () => chain().toggleHighlight().run(),
  () => editor.isActive('highlight'),
);
const color = document.createElement('input');
color.type = 'color';
color.title = 'Text color';
color.setAttribute('aria-label', color.title);
const picker = document.createElement('label');
picker.className = 'colorPicker';
picker.title = color.title;
picker.append(createElement(Baseline), color);
row.append(picker);
actions.set('Home / Font color', () => {
  selectTab('Home');
  color.click();
});
color.onchange = () => {
  chain().setColor(color.value).run();
  picker.style.setProperty('--ink', color.value);
};
tool('Font effects', SquareArrowOutUpRight, () => formatDialog(editor, modal('Font effects'), () => dialog.close()));
section('Paragraph');
tool(
  'Bullet list',
  List,
  () => chain().toggleBulletList().run(),
  () => editor.isActive('bulletList'),
);
tool(
  'Numbered list',
  ListOrdered,
  () => chain().toggleOrderedList().run(),
  () => editor.isActive('orderedList'),
);
tool('Decrease indent', IndentDecrease, () => listOrIndent(-1));
tool('Increase indent', IndentIncrease, () => listOrIndent(1));
tool(
  'Show paragraph marks',
  Pilcrow,
  () => {
    article.classList.toggle('marks');
    sync();
  },
  () => article.classList.contains('marks'),
);
line();
for (const [align, icon] of Object.entries({
  left: AlignLeft,
  center: AlignCenter,
  right: AlignRight,
  justify: AlignJustify,
}))
  tool(
    'Align ' + align,
    icon,
    () => chain().setTextAlign(align).run(),
    () => editor.isActive({ textAlign: align }),
  );
const spacing = tool('Line spacing', lineIcons.spacing, () =>
  menu(
    spacing,
    Object.fromEntries(
      ['1', '1.15', '1.5', '2', '2.5', '3'].map((v) => [
        v,
        () =>
          chain()
            .updateAttributes(editor.isActive('heading') ? 'heading' : 'paragraph', { spacing: v })
            .run(),
      ]),
    ),
  ),
);
tool('Paragraph settings', SquareArrowOutUpRight, () =>
  formatDialog(editor, modal('Paragraph settings'), () => dialog.close(), true),
);
section('Lists');
const schemeButton: HTMLElement = small('Multilevel list', ListTree, () =>
  menu(schemeButton, Object.fromEntries(Object.entries(SCHEMES).map(([k, v]) => [v.label, () => applyScheme(editor, k)]))),
);
const formatButton: HTMLElement = small('Number format', ListOrdered, () =>
  menu(formatButton, Object.fromEntries(Object.entries(NUMBER_FORMATS).map(([k, v]) => [v.label, () => setNumberFormat(editor, k)]))),
);
line();
const bulletButton: HTMLElement = small('Bullet style', List, () =>
  menu(bulletButton, {
    ...Object.fromEntries(BULLETS.map((b) => [b + '  bullet', () => setBullet(editor, b)])),
    'Define new bullet…': defineBullet,
  }),
);
const levelButton: HTMLElement = small('List level', ListTree, () =>
  menu(
    levelButton,
    Object.fromEntries(
      Array.from({ length: 9 }, (_, i) => [
        'Level ' + (i + 1),
        () => {
          if (!listLevel(editor)) return message('Put the cursor in a list item first.');
          if (!changeListLevel(editor, i + 1)) message('That item cannot go to level ' + (i + 1) + ' here: a level needs an item above it at the level before.');
        },
      ]),
    ),
  ),
);
line();
small('Restart numbering', ListRestart, () => {
  if (!restartNumbering(editor)) message('Put the cursor in a numbered list first.');
});
small('Set numbering value', Hash, setStartValue);
function setStartValue() {
  const box = modal('Set numbering value');
  const input = Object.assign(document.createElement('input'), { type: 'number', min: '1', max: '9999', value: '1' });
  input.setAttribute('aria-label', 'Start numbering at');
  box.append('Start numbering at', input);
  const note = document.createElement('p');
  note.setAttribute('role', 'status');
  box.append(note);
  button(box, 'Apply', () => {
    if (!setNumberingValue(editor, Number(input.value))) return void (note.textContent = 'Put the cursor in a numbered list and choose 1–9999.');
    dialog.close();
  });
  input.select();
}
function defineBullet() {
  const box = modal('Define new bullet');
  const input = Object.assign(document.createElement('input'), { type: 'text', maxLength: 2, value: '' });
  input.setAttribute('aria-label', 'Bullet character');
  input.placeholder = 'Type or paste one character';
  const row = document.createElement('div');
  row.className = 'emoji-grid';
  for (const e of ['★', '✔', '➜', '❖', '♦', '☐', '✦', '▶', '●', '○'])
    button(row, e, () => {
      input.value = e;
    });
  const note = document.createElement('p');
  note.setAttribute('role', 'status');
  box.append(input, row, note);
  button(box, 'Apply', () => {
    const marker = cleanBullet(input.value);
    if (!marker) return void (note.textContent = 'Enter one character (not a quote or backslash).');
    dialog.close();
    setBullet(editor, marker);
  });
  input.focus();
}
section('Styles');
function setStyle(v: string) {
  const custom = page.styles[v];
  if (custom?.kind === 'character') {
    chain().setMark('charStyle', { name: custom.name }).run();
  } else if (custom) {
    const type = editor.isActive('heading') ? 'heading' : 'paragraph';
    chain().updateAttributes(type, { pstyle: custom.name }).run();
  } else {
    if (v === 'Normal') chain().setParagraph().run();
    else
      chain()
        .setHeading({ level: Number(v.slice(-1)) as 1 })
        .run();
    chain().updateAttributes('paragraph', { pstyle: null }).updateAttributes('heading', { pstyle: null }).run();
  }
  sync();
}
for (const name of ['Normal', 'Heading 1', 'Heading 2']) {
  const b = button(row, name, () => setStyle(name));
  b.className = 'styleCard';
  b.prepend(Object.assign(document.createElement('span'), { textContent: 'AaBbCc' }));
  actions.set('Home / ' + name, () => setStyle(name));
}
const style = choice(
  'Paragraph style',
  ['Normal', ...Array.from({ length: 6 }, (_, i) => 'Heading ' + (i + 1))],
  setStyle,
);
for (const option of Array.from(style.options)) actions.set('Home / ' + option.value, () => setStyle(option.value));
line();
small('Styles pane', PanelRight, stylePane);
small('New style', SquarePlus, createStyle);
small('Inspector', ScanSearch, styleInspector);
section('Editing');
small('Find', Search, find);
line();
small('Replace', Replace, find);
function goToPage() {
  if (page.pageless) return message('Switch off Pageless in View to navigate by page.');
  const box = modal('Go to page');
  const input = document.createElement('input');
  input.type = 'number';
  input.min = '1';
  input.max = String(pageStarts.length);
  input.value = '1';
  input.required = true;
  input.setAttribute('aria-label', 'Page number');
  box.append('Page 1–' + input.max, input);
  const go = button(box, 'Go to page', () => {
    if (!input.reportValidity()) return;
    const scroller = article.closest('main')!;
    const top = article.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop;
    dialog.close();
    scroller.scrollTop =
      top + pageStarts[Number(input.value) - 1] * (Number(article.style.zoom) || 1) - el('ruler').offsetHeight - 10;
  });
  input.onkeydown = (e) => {
    if (e.key === 'Enter') go.click();
  };
  input.select();
}
el('pages').onclick = goToPage;
actions.set('Home / Go to page', goToPage);
actions.set('Home / Advanced find', find);
actions.set('Home / Find next', () => (search.hidden ? find() : locate(1)));
actions.set('Home / Find previous', () => (search.hidden ? find() : locate(-1)));
line();
small('Select all', TextSelect, () => chain().selectAll().run());
section('Write');
small('Checklist', ListChecks, () => chain().toggleTaskList().run());
small('Emoji', Smile, emojiPicker);
line();
small('Quick insert', AtSign, () => quickInsert(false));
small('QR code', QrCode, qrCode);
line();
small('Copy as Markdown', CopyIcon, copyMarkdown);
small('Paste Markdown', ClipboardPaste, pasteMarkdown);
section('Voice');
big('Dictate', Mic, () => dictate(modal('Dictate'), write));
section('Proofing');
big('Editor', SpellCheck2, () => {
  const box = modal('Editor');
  const text = editor.getText();
  const repeated = Array.from(text.matchAll(/\b([A-Za-z]+)\s+\1\b/gi), (match) => match[0]);
  const long = text.split(/[.!?]+/).filter((s) => s.trim().split(/\s+/).length > 30);
  box.append(
    Object.assign(document.createElement('p'), {
      textContent: repeated.length + ' repeated words · ' + long.length + ' sentences over 30 words',
    }),
  );
  for (const issue of new Set([...repeated, ...long]))
    button(box, issue.trim().slice(0, 80), () => {
      dialog.close();
      search.hidden = false;
      query.value = issue.trim().split('\n')[0];
      index = 0;
      locate();
    });
  button(box, 'Enable browser spellcheck', () => {
    editor.view.dom.spellcheck = true;
    dialog.close();
    editor.commands.focus();
  });
});
function sync() {
  positionLineFocus();
  pageInk.refresh();
  refreshRuler();
  const level = editor.getAttributes('heading').level;
  const wanted = [...BUILT_IN, ...Object.keys(page.styles)];
  if (style.options.length !== wanted.length || wanted.some((n, i) => style.options[i].value !== n))
    style.replaceChildren(...wanted.map((n) => new Option(page.styles[n]?.kind === 'character' ? n + ' (character)' : n, n)));
  const named = editor.getAttributes(level ? 'heading' : 'paragraph').pstyle;
  style.value = named && page.styles[named] ? named : level ? 'Heading ' + level : 'Normal';
  const attrs = editor.getAttributes('textStyle');
  font.value = attrs.fontFamily || 'Inter';
  size.value = attrs.fontSize?.replace('pt', '') || (level ? '' : '12');
  states.forEach((fn) => fn());
  const shapeSelected = editor.isActive('image') && !!editor.getAttributes('image').shape;
  const graphicKind = kindOf(currentGraphic(editor)?.graphic);
  for (const [name, shown] of [
    ['Table Layout', editor.isActive('table')],
    ['Table Design', editor.isActive('table')],
    ['Picture Format', editor.isActive('image')],
    ['Shape Format', shapeSelected],
    ['Chart Design', graphicKind === 'chart'],
    ['SmartArt Design', graphicKind === 'diagram'],
    ['Equation', editor.isActive('formula')],
    ['Header & Footer', hfMode],
  ] as const) {
    const b = nav.querySelector<HTMLButtonElement>('[title="' + name + '"]')!;
    b.hidden = !shown;
    if (b.hidden && b.classList.contains('selected')) selectTab('Home');
  }
}
function pageBreak() {
  chain()
    .insertContent([{ type: 'pageBreak' }, { type: 'paragraph' }])
    .run();
  const target = editor;
  requestAnimationFrame(() => {
    if (target !== editor) return;
    const bounds = target.view.coordsAtPos(target.state.selection.head);
    const scroller = article.closest('main')!;
    const viewport = scroller.getBoundingClientRect();
    if (bounds.bottom > viewport.bottom || bounds.top < viewport.top + 20) {
      scroller.scrollTop += bounds.top - viewport.top - 130;
    }
  });
}
function insertNote(kind: string) {
  textInput(kind, (text) => {
    if (!text.trim()) return;
    chain()
      .insertContent({
        type: 'noteReference',
        attrs: { kind: kind === 'Footnote' ? 'footnote' : 'endnote', note: text.trim() },
      })
      .run();
  });
}
function manageNotes() {
  const box = modal('Footnotes and endnotes');
  const notes = documentNotes(editor);
  if (!notes.length) box.textContent = 'Insert a footnote or endnote from References.';
  for (const item of notes) {
    const row = document.createElement('div');
    row.className = 'template-entry';
    box.append(row);
    const original = editor.state.doc.nodeAt(item.pos);
    function valid() {
      if (editor.state.doc.nodeAt(item.pos) === original) return true;
      message('The note moved. Open the notes list again.');
      return false;
    }
    button(row, item.kind + ' ' + formatNumber(item.number, cleanNoteFormat(item.kind === 'footnote' ? page.noteFoot : page.noteEnd, '1, 2, 3')) + ' · ' + item.note, () => {
      if (!valid()) return;
      dialog.close();
      chain().setNodeSelection(item.pos).scrollIntoView().run();
    });
    button(
      row,
      'Edit ' + item.kind + ' ' + item.number,
      () =>
        textInput(
          'Edit note',
          (text) => {
            if (text.trim() && valid())
              editor.view.dispatch(
                editor.state.tr.setNodeMarkup(item.pos, undefined, { kind: item.kind, note: text.trim() }),
              );
          },
          item.note,
        ),
      PencilLine,
    );
    button(
      row,
      'Delete ' + item.kind + ' ' + item.number,
      () => {
        if (!valid()) return;
        editor.view.dispatch(editor.state.tr.delete(item.pos, item.pos + 1));
        manageNotes();
      },
      Trash2,
    );
  }
}
function visitFootnote() {
  const items = documentNotes(editor).filter((n) => n.kind === 'footnote');
  const target = items.find((item) => item.pos > editor.state.selection.from) ?? items[0];
  if (target) chain().setNodeSelection(target.pos).scrollIntoView().run();
  else message('This tab has no footnotes.');
}
let hfMode = false;
const hfInputs = {} as Record<HFKind, HTMLInputElement>;
let hfStatus: HTMLElement | undefined;
function applyHeaderFooter() {
  el('pageHeader').textContent = effective(sections.all, sections.index, 'header', page.header).text;
  el('pageFooter').textContent = effective(sections.all, sections.index, 'footer', page.footer).text;
  paginate();
  for (const kind of ['header', 'footer'] as const) {
    const input = hfInputs[kind];
    if (input && document.activeElement !== input) input.value = effective(sections.all, sections.index, kind, page[kind]).text;
  }
  if (hfStatus) {
    const linked = isLinked(sections.all, sections.index, 'header') && isLinked(sections.all, sections.index, 'footer');
    hfStatus.textContent = `Section ${sections.index + 1} of ${sections.names.length}${sections.index ? (linked ? ' · linked to previous' : ' · own header and footer') : ''}`;
  }
}
function openHeaderFooter(kind: HFKind) {
  hfMode = true;
  article.dataset.hf = 'true';
  sync();
  selectTab('Header & Footer');
  applyHeaderFooter();
  hfInputs[kind]?.focus();
}
function closeHeaderFooter() {
  hfMode = false;
  article.dataset.hf = '';
  sync();
  selectTab('Home');
  editor.commands.focus();
}
function goSection(delta: number) {
  const to = sections.index + delta;
  if (to < 0 || to >= sections.names.length) return message(delta < 0 ? 'This is the first section.' : 'This is the last section.');
  disconnect();
  sections.activate(editor, to);
  refreshTab(false);
}
function pagePart(kind: 'header' | 'footer') {
  textInput(kind === 'header' ? 'Header' : 'Footer', (text) => layout({ [kind]: text }), page[kind]);
}
function pageNumbers() {
  layout({ numbered: !page.numbered });
}
function draw(kind: string) {
  selectTab('Draw');
  if (kind === 'Drawing canvas') insertCanvas(editor);
  pageInk.choose(kind === 'Rectangle' ? 'Rectangle' : kind === 'Edit drawing' ? 'Lasso' : 'Pen');
}
section('Select');
big('Select similar', SimilarW, () => {
  const r = selectSimilar(editor, 1);
  status.textContent = r.total ? `${r.total} passage${r.total === 1 ? '' : 's'} with this formatting. Press again for the next.` : 'No text with this formatting';
});
big('Select objects', MousePointer2, () => {
  const n = selectObject(editor, 1);
  status.textContent = n ? `${n} object${n === 1 ? '' : 's'} in the document. Press again for the next.` : 'There are no pictures, shapes or text boxes';
});
big('Select column', Cols3W, () => {
  if (!selectTablePart(editor, 'column')) message('Click inside a table first.');
});
section('Characters');
const scaleMenu = big('Character scale', ScaleW, () =>
  menu(
    scaleMenu,
    Object.fromEntries(
      [50, 66, 80, 100, 120, 150, 200].map((p) => [p + '%', () => (p === 100 ? chain().unsetMark('charScale').run() : chain().setMark('charScale', { pct: p }).run())]),
    ),
  ),
);
const encloseMenu = big('Enclose characters', CircleW, () =>
  menu(encloseMenu, {
    None: () => chain().unsetMark('enclose').run(),
    Circle: () => chain().setMark('enclose', { shape: 'circle' }).run(),
    Square: () => chain().setMark('enclose', { shape: 'square' }).run(),
    'Rounded square': () => chain().setMark('enclose', { shape: 'rounded' }).run(),
    Triangle: () => chain().setMark('enclose', { shape: 'triangle' }).run(),
    Diamond: () => chain().setMark('enclose', { shape: 'diamond' }).run(),
  }),
);
big('Phonetic guide', Languages, () =>
  textInput(
    'Phonetic guide (small text shown above the selection; leave empty to remove)',
    (t) => (t.trim() ? chain().setMark('phonetic', { text: t.trim().slice(0, 40) }).run() : chain().unsetMark('phonetic').run()),
    editor.getAttributes('phonetic').text ?? '',
  ),
);
const asianMenu = big('Asian typography', Languages, () => {
  const a = editor.getAttributes(editor.isActive('heading') ? 'heading' : 'paragraph').asian ?? {};
  const set = (patch: Record<string, boolean>) => chain().updateAttributes(editor.isActive('heading') ? 'heading' : 'paragraph', { asian: { ...a, ...patch } }).run();
  menu(asianMenu, {
    [(a.strict ? '✓ ' : '') + 'Strict line-break rules']: () => set({ strict: !a.strict }),
    [(a.hang ? '✓ ' : '') + 'Hang punctuation at line end']: () => set({ hang: !a.hang }),
    [(a.latinBreak ? '✓ ' : '') + 'Break long Latin words anywhere']: () => set({ latinBreak: !a.latinBreak }),
  });
});
section('Move and keyboard');
big('Move paragraph up', UpW, () => moveBlock(editor, -1));
big('Move paragraph down', DownW, () => moveBlock(editor, 1));
big('Column break', Cols3W, () => chain().insertContent({ type: 'columnBreak' }).run());
big('Toggle Unicode', HashW, () => {
  if (!toggleUnicodeAt(editor)) message('Type a hex code such as 00e9 or 2603 and press this again, or select one character to see its code.');
});
big('Spike: cut', Scissors, () => {
  if (spikeCut(editor)) status.textContent = `Spike holds ${spike.count} item${spike.count === 1 ? '' : 's'}`;
  else message('Select some text to add to the spike.');
});
big('Spike: insert all', BookmarkPlus, () => {
  if (!spikeInsert(editor)) message('The spike is empty. Cut text to it first.');
});
section('Defaults');
big('Font as default', Baseline, () => {
  const a = editor.getAttributes('textStyle'), fam = String(a.fontFamily || '').split(',')[0].replace(/["']/g, '').trim(), size = parseFloat(a.fontSize);
  const patch: Partial<typeof page> = {};
  if (cleanBodyFont(fam)) patch.bodyFont = fam;
  if (cleanBodySize(size) !== undefined) patch.bodySize = cleanBodySize(size);
  if (!Object.keys(patch).length) return message('Select text that uses one of these fonts (' + BODY_FONTS.join(', ') + ') with a size, then try again.');
  saveDefaults({ ...loadDefaults(), ...patch });
  layout(patch);
  status.textContent = 'Font saved as the default for new documents';
});
big('Paragraph as default', Pilcrow, () => {
  const a = editor.getAttributes(editor.isActive('heading') ? 'heading' : 'paragraph');
  const line = cleanLine(a.spacing), after = cleanAfter(a.blockStyle?.after);
  if (line === undefined && after === undefined) return message('Set a line spacing or space after on this paragraph first (Layout > Spacing).');
  const patch = { spacing: 'Custom', spacingLine: line ?? page.spacingLine ?? 1.15, spacingAfter: after ?? page.spacingAfter ?? 8 };
  saveDefaults({ ...loadDefaults(), ...patch });
  layout(patch);
  status.textContent = 'Paragraph spacing saved as the default for new documents';
});
big('Styles as default', Palette, () => {
  saveDefaults({ ...loadDefaults(), styles: page.styles as Record<string, unknown> });
  status.textContent = loadDefaults().styles ? 'Styles saved: new documents will start with them' : 'These styles are too large to save as the default';
});
tab('Insert');
section('Pages');
big('New tab', PanelsTopLeft, () => {
  outline.hidden = false;
  disconnect();
  sections.create(editor);
  refreshTab();
});
const coverButton: HTMLElement = big('Cover page', FilePlus2, () =>
  menu(coverButton, Object.fromEntries((['Classic', 'Bold', 'Minimal'] as CoverStyle[]).map((s) => [s, () => coverDialog(s)]))),
);
big('Page break', lineIcons.pageBreak, pageBreak);
big('Blank page', File, () => {
  editor.commands.focus('end');
  pageBreak();
});
section('Tables');
big('Table', Table, table);
const quickButton: HTMLElement = big('Quick tables', LayoutGrid, () =>
  menu(quickButton, Object.fromEntries(QUICK_TABLES.map((n) => [n, () => insertQuickTable(n)]))),
);
big('Table grid', Grid3x3, insertGrid);
big('Spreadsheet', Grid3x3, spreadsheetDialog);
big('Text to table', FileSpreadsheet, () =>
  textInput(
    'Tab or comma separated text',
    (text) => {
      if (!text.trim()) return;
      try {
        chain().insertContent(textTable(text)).run();
      } catch {
        message('Choose fewer rows or columns.');
      }
    },
    selection(),
  ),
);
section('Illustrations');
big('Pictures', ImagePlus, image);
const shapesButton: HTMLElement = big('Shapes', Shapes, () =>
  menu(shapesButton, {
    ...Object.fromEntries(SHAPE_KINDS.map((k) => [k, () => shapeDialog(null, k)])),
    'Draw freehand…': () => draw('Rectangle'),
  }),
);
big('Icons', Star, () => void iconDialog());
big('3D models', Shapes, modelDialog);
big('Chart', ChartColumn, () => graphicDialog(editor, modal('Chart'), () => dialog.close(), 'Columns'));
big('Diagram', Network, () => graphicDialog(editor, modal('Diagram'), () => dialog.close(), 'Process'));
section('Links');
big('Link', Link, link);
big('Bookmark', BookmarkAdd, bookmarkDialog);
big('Cross-reference', Link2, crossReferenceDialog);
big('Comment', MessageSquarePlus, annotate);
section('Building blocks');
small('Text box', SquareDashedBottom, insertTextBox);
small('Quick parts', Boxes, quickParts);
line();
small('Signature line', PenLine, signatureDialog);
small('Document property', FileText, propertiesDialog);
line();
small('WordArt', Sparkles, () => wordArtDialog(null));
small('Drop cap', TypeIcon, () => setBlock({ dropCap: !editor.getAttributes(editor.isActive('heading') ? 'heading' : 'paragraph').blockStyle?.dropCap }));
small('Text from file', FileInput, textFromFile);
section('Header & Footer');
big('Header', PanelTop, () => pagePart('header'));
big('Footer', PanelBottom, () => pagePart('footer'));
big('Edit header', PanelTop, () => openHeaderFooter('header'));
big('Edit footer', PanelBottom, () => openHeaderFooter('footer'));
big('Page options', FilePenLine, () => {
  const box = modal('Headers and page numbers');
  function field(name: string, value: string | boolean, type = 'text') {
    const label = document.createElement('label'),
      input = document.createElement('input');
    input.type = type;
    if (typeof value === 'boolean') input.checked = value;
    else input.value = value;
    label.append(name, input);
    box.append(label);
    return input;
  }
  const numbered = field('Show page numbers', page.numbered, 'checkbox');
  const start = field('Start at', String(page.startNumber), 'number');
  start.min = '1';
  start.max = '9999';
  start.required = true;
  const first = field('Different first page', page.differentFirst, 'checkbox');
  const header = field('First page header', page.firstHeader),
    footer = field('First page footer', page.firstFooter);
  const even = field('Different odd and even pages', page.differentEven, 'checkbox');
  const evenHeader = field('Even page header', page.evenHeader),
    evenFooter = field('Even page footer', page.evenFooter);
  const refresh = () => {
    evenHeader.disabled = evenFooter.disabled = !even.checked;
    header.disabled = footer.disabled = !first.checked;
    start.disabled = !numbered.checked;
  };
  first.onchange = even.onchange = numbered.onchange = refresh;
  refresh();
  button(box, 'Apply', () => {
    if (!start.reportValidity()) return;
    layout({
      numbered: numbered.checked,
      startNumber: start.disabled ? page.startNumber : Number(start.value),
      differentFirst: first.checked,
      differentEven: even.checked,
      evenHeader: evenHeader.value,
      evenFooter: evenFooter.value,
      firstHeader: header.value,
      firstFooter: footer.value,
      pageless: false,
    });
    dialog.close();
  });
});
big('Page number', FileDigit, pageNumbers);
for (const name of ['Format page numbers', 'Different first page', 'Different odd and even pages'])
  actions.set('Insert / ' + name, actions.get('Insert / Page options')!);
actions.set('Insert / Remove header', () => layout({ header: '', evenHeader: '', firstHeader: '' }));
actions.set('Insert / Remove footer', () => layout({ footer: '', evenFooter: '', firstFooter: '' }));
section('Text');
big('Date', Calendar, () => write(new Date().toLocaleDateString(region())));
big('Time', Clock, () => write(new Date().toLocaleTimeString()));
big('Horizontal rule', Minus, () => chain().setHorizontalRule().run());
const autoTextMenu = big('AutoText', Boxes, () => {
  const parts = loadParts();
  const items: Record<string, () => unknown> = {};
  for (const part of parts) items[part.name] = () => chain().insertContent(part.content).run();
  items['Save selection to AutoText…'] = quickParts;
  menu(autoTextMenu, items);
});
const objectMenu = big('Object', Shapes, () =>
  menu(objectMenu, {
    'Text from file…': () => void textFromFile(),
    'Spreadsheet…': spreadsheetDialog,
    '3D model…': modelDialog,
    'Equation…': () => equationDialog(editor, modal('Equation'), () => dialog.close()),
    'Chart…': () => graphicDialog(editor, modal('Chart'), () => dialog.close(), 'Columns'),
    'Signature line…': signatureDialog,
  }),
);
section('Symbols');
small('Nonbreaking space', Space, () => insertText('\u00a0'));
small('Nonbreaking hyphen', Minus, () => insertText('\u2011'));
small('Optional hyphen', Scissors, () => insertText('\u00ad'));
big('Symbol', Omega, () => {
  const box = modal('Symbols');
  box.className = 'symbols';
  for (const s of '©®™€£¥§¶±×÷∞≈≠≤≥√∑∫π∆αβγδελΩµ°•…→←↑↓✓✕★')
    button(box, s, () => {
      dialog.close();
      write(s);
    });
});
big('Equation', Sigma, () => equationDialog(editor, modal('Equation'), () => dialog.close()));
tab('Draw');
section('Tools');
pageInk.buttons.set(
  '',
  big('Select', MousePointer2, () => {
    pageInk.choose('');
    editor.view.focus();
  }),
);
pageInk.buttons.set(
  'Lasso',
  big('Lasso select', Lasso, () => pageInk.choose('Lasso')),
);
section('Ink');
for (const [name, svg] of [
  ['Pen', PenTool],
  ['Pencil', Pencil],
  ['Eraser', Eraser],
  ['Arrow', MoveUpRight],
  ['Highlighter', Highlighter],
  ['Line', Minus],
  ['Rectangle', Square],
  ['Ellipse', Circle],
] as const)
  pageInk.buttons.set(
    name,
    big(name, svg, () => {
      selectTab('Draw');
      pageInk.choose(pageInk.active() === name ? '' : name);
    }),
  );
const snapButton = big('Ink to shape', Shapes, () => {
  snapButton.setAttribute('aria-pressed', String(pageInk.toggleShapes()));
  if (snapButton.getAttribute('aria-pressed') === 'true' && !['Pencil', 'Pen'].includes(pageInk.active()))
    pageInk.choose('Pen');
});
snapButton.title = 'Straighten pen and pencil lines, rectangles and ellipses';
snapButton.setAttribute('aria-pressed', 'false');
section('Custom pens');
const penGroup = group;
function renderPens() {
  penGroup.replaceChildren();
  const holder = document.createElement('div');
  holder.className = 'line';
  penGroup.append(holder);
  for (const pen of loadPens())
    button(holder, pen.name, () => {
      selectTab('Draw');
      pageInk.choose(pen.base);
      pageInk.color.value = pen.color;
      pageInk.size.value = String(pen.width);
    }).style.borderBottom = '3px solid ' + pen.color;
  button(holder, 'Add pen', penDialog);
  if (!loadPens().length) holder.append(Object.assign(document.createElement('small'), { textContent: ' Save your favourite colour and thickness as a pen.' }));
}
renderPens();
section('Stroke');
row.append(pageInk.color);
line();
row.append(pageInk.size);
pageInk.choose('');
section('Page');
big('Clear ink', Trash2, pageInk.clear);
big('Ink replay', Play, pageInk.replay);
section('Canvas');
big('Drawing canvas', Shapes, () => draw('Drawing canvas'));
big('Edit drawing', PenTool, () => draw('Edit drawing'));
tab('Design');
section('Document formatting');
for (const [name, svg] of [
  ['Modern', Text],
  ['Classic', LetterText],
  ['Book', BookOpen],
  ['Typewriter', Keyboard],
] as const)
  big(name, svg, () => layout({ design: name }));
section('Advanced formatting');
const themeMenu = big('Themes', Palette, () =>
  menu(themeMenu, Object.fromEntries(THEMES.map((t) => [t.name + (page.theme === t.name ? '  ✓' : ''), () => layout({ theme: t.name })]))),
);
const spacingMenu = big('Paragraph spacing', Pilcrow, () =>
  menu(
    spacingMenu,
    Object.fromEntries(
      SPACINGS.map((s) => [`${s.name}${page.spacing === s.name ? '  ✓' : ''} (${s.line} lines, ${s.after} pt after)`, () => layout({ spacing: s.name })]),
    ),
  ),
);
big('Set as default', BookmarkPlus, () => {
  status.textContent = saveDefaults({
    ...loadDefaults(),
    design: page.design,
    paperColor: page.paperColor,
    theme: page.theme,
    spacing: page.spacing,
    margin: page.margin,
    landscape: page.landscape,
    paper: page.paper,
    columns: page.columns,
  })
    ? 'Saved as the default for new documents'
    : 'Could not save the default in this browser';
});
big('Reset defaults', RefreshCw, () => {
  resetDefaults();
  status.textContent = 'New documents will use the original defaults';
});
big('Font effects', Baseline, () => formatDialog(editor, modal('Font effects'), () => dialog.close()));
big('Paragraph settings', Pilcrow, () => formatDialog(editor, modal('Paragraph settings'), () => dialog.close(), true));
section('Page background');
big('Watermark', Stamp, watermarkDialog);
big('Page color', Palette, pageColorDialog);
const borderButton = big('Page borders', SquareDashed, () => layout({ pageBorder: !page.pageBorder, pageless: false }));
states.push(() => borderButton.setAttribute('aria-pressed', String(page.pageBorder)));
for (const [name, paperColor] of [
  ['White', '#ffffff'],
  ['Ivory', '#fffaf0'],
  ['Mist', '#eef4f9'],
])
  big(name, Palette, () => layout({ paperColor }));
section('Styles');
big('Quote', Quote, () => chain().toggleBlockquote().run());
big('Code block', Code, () => chain().toggleCodeBlock().run());
tab('Layout');
section('Page setup');
big('Margins', lineIcons.margin, pageSetup);
big('Orientation', lineIcons.orientation, () => layout({ landscape: !page.landscape }));
big('Size', lineIcons.paperSize, pageSetup);
const columnMenu = big('Columns', Columns2, () =>
  menu(columnMenu, {
    'One column': () => layout({ columns: 1, pageless: false }),
    'Two columns': () => layout({ columns: 2, pageless: false }),
    'Three columns': () => layout({ columns: 3, pageless: false }),
  }),
);
big('Breaks', lineIcons.pageBreak, pageBreak);
const numbersButton = big('Line numbers', ListOrdered, () => layout({ lineNumbers: !page.lineNumbers }));
states.push(() => numbersButton.setAttribute('aria-pressed', String(page.lineNumbers)));
const hyphenButton = big('Hyphenation', Scissors, () => layout({ hyphenate: !page.hyphenate }));
states.push(() => hyphenButton.setAttribute('aria-pressed', String(page.hyphenate)));
const directionButton = big('Text direction', Languages, () => layout({ rtl: !page.rtl }));
states.push(() => directionButton.setAttribute('aria-pressed', String(page.rtl)));
section('Paragraph');
big('Indent left', IndentDecrease, () => listOrIndent(-1));
big('Indent right', IndentIncrease, () => listOrIndent(1));
section('Spacing');
function setBlock(patch: Record<string, number | boolean>) {
  const type = editor.isActive('heading') ? 'heading' : 'paragraph';
  const current = editor.getAttributes(type).blockStyle ?? {};
  chain()
    .updateAttributes(type, { blockStyle: { before: 0, after: 8, firstLine: 0, widows: true, ...current, ...patch } })
    .run();
}
const beforeButton: HTMLElement = small('Space before', ArrowUpToLine, () =>
  menu(beforeButton, Object.fromEntries([0, 6, 12, 18, 24].map((n) => [n + ' pt', () => setBlock({ before: n })]))),
);
const afterButton: HTMLElement = small('Space after', ArrowDownToLine, () =>
  menu(afterButton, Object.fromEntries([0, 6, 8, 12, 18, 24].map((n) => [n + ' pt', () => setBlock({ after: n })]))),
);
line();
const lineSpacingButton: HTMLElement = small('Line spacing', lineIcons.spacing, () =>
  menu(
    lineSpacingButton,
    Object.fromEntries(
      ['1', '1.15', '1.5', '2', '2.5', '3'].map((v) => [
        v,
        () => chain().updateAttributes(editor.isActive('heading') ? 'heading' : 'paragraph', { spacing: v }).run(),
      ]),
    ),
  ),
);
small('Paragraph settings', SquareArrowOutUpRight, () => formatDialog(editor, modal('Paragraph settings'), () => dialog.close(), true));
section('Page tools');
big('Page setup…', lineIcons.margin, pageSetup);
const gridMenu = big('Document grid', Grid3x3, () =>
  menu(gridMenu, Object.fromEntries(GRIDS.map((g) => [(page.grid === g ? '✓ ' : '') + (g === 'None' ? 'No grid' : g === 'Lines' ? 'Line grid' : 'Line and character grid'), () => layout({ grid: g })]))),
);
const alignMenu = big('Vertical alignment', AlignVerticalJustifyCenter, () =>
  menu(
    alignMenu,
    Object.fromEntries(
      VALIGNS.map((v) => [(page.vAlign === v ? '✓ ' : '') + v, () => (page.columns > 1 && v !== 'Top' ? message('Vertical alignment works with one column.') : layout({ vAlign: v }))]),
    ),
  ),
);
let beforeFit: Partial<typeof page> | null = null;
const pageCount = () =>
  new Promise<number>((done) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(() => done(pageStarts.length), 80))));
big('Fit to one page', Shrink, async () => {
  if (page.pageless) return message('Switch to page view first (View > Pageless).');
  beforeFit = { spacing: page.spacing, margin: page.margin, leftMargin: page.leftMargin, rightMargin: page.rightMargin, bottomMargin: page.bottomMargin, fontScale: page.fontScale };
  const r = await fitToOnePage(pageCount, (p) => layout(p as Partial<typeof page>));
  if (!r.used.length) beforeFit = null;
  status.textContent = r.used.length ? (r.fitted ? 'Fits on one page after: ' : 'Still more than one page after: ') + r.used.join(', ') : 'Already fits on one page';
  if (!r.fitted) message('This is more than one page even at the smallest settings. Shorten the text or split it.');
});
big('Undo fit', RotateCcw, () => {
  if (!beforeFit) return message('Nothing to undo. Use Fit to one page first.');
  layout(beforeFit);
  beforeFit = null;
});
section('Arrange');
const requireObject = (ok: boolean) => { if (!ok) message('Click a picture or shape first.'); return ok; };
const positionMenu = big('Position', Move3d, () =>
  menu(positionMenu, {
    'In line with text': () => requireObject(positionObject(editor, 'inline')),
    'Square, left': () => requireObject(positionObject(editor, 'left')),
    'Square, right': () => requireObject(positionObject(editor, 'right')),
    'Top and bottom, centered': () => requireObject(positionObject(editor, 'center')),
  }),
);
big('Bring forward', BringToFrontW, () => requireObject(shiftZ(editor, 1)));
big('Send backward', SendToBackW, () => requireObject(shiftZ(editor, -1)));
big('Bring to front', BringToFrontW, () => requireObject(bringToFront(editor)));
big('Send to back', SendToBackW, () => requireObject(sendToBack(editor)));
big('Selection pane', LayersW, () => selectionPane());
const objAlignMenu = big('Align', AlignCenter, () =>
  menu(objAlignMenu, { 'Align left': () => requireObject(alignObject(editor, 'left')), 'Align center': () => requireObject(alignObject(editor, 'center')), 'Align right': () => requireObject(alignObject(editor, 'right')) }),
);
const groupMenu = big('Group', GroupW, () =>
  menu(groupMenu, {
    'Group selected pictures side by side': () => void groupPictures(editor, 'row').then((n) => (n ? (status.textContent = `${n} pictures grouped into one`) : message('Select two or more pictures (drag across them) first.'))),
    'Group selected pictures in a column': () => void groupPictures(editor, 'column').then((n) => (n ? (status.textContent = `${n} pictures grouped into one`) : message('Select two or more pictures (drag across them) first.'))),
  }),
);
const rotateMenu = big('Rotate', RotateCw, () =>
  menu(rotateMenu, {
    'Rotate right 90°': () => requireObject(rotateObject(editor, 90)),
    'Rotate left 90°': () => requireObject(rotateObject(editor, -90)),
    'Flip horizontal': () => requireObject(flipObject(editor, 'h')),
    'Flip vertical': () => requireObject(flipObject(editor, 'v')),
  }),
);
section('Page background');
big('Watermark', Stamp, watermarkDialog);
big('Page color', Palette, pageColorDialog);
const layoutBorder = big('Page borders', SquareDashed, () => layout({ pageBorder: !page.pageBorder, pageless: false }));
states.push(() => layoutBorder.setAttribute('aria-pressed', String(page.pageBorder)));
tab('References');
section('Contents');
function addList(kind: Kind, empty: string) {
  if (!insertList(editor, kind, page)) message(empty);
}
function refreshReferences(kind?: Kind) {
  if (!refreshLists(editor, page, kind)) message('No fields need updating in this tab.');
}
big('Table of contents', TableOfContents, () =>
  addList('Contents', 'Apply a heading style to at least one paragraph first.'),
);
big('Update table', RefreshCw, () => refreshReferences('Contents'));
const addTextMenu = big('Add text', ListTree, () =>
  menu(addTextMenu, {
    'Do not show in contents': () => setTocLevel(editor, 0) || message('Headings already appear in the contents.'),
    'Level 1': () => setTocLevel(editor, 1) || message('Headings already appear in the contents.'),
    'Level 2': () => setTocLevel(editor, 2) || message('Headings already appear in the contents.'),
    'Level 3': () => setTocLevel(editor, 3) || message('Headings already appear in the contents.'),
  }),
);
big('Remove contents', ListX, () => {
  if (!refreshLists(editor, page, 'Contents', true)) message('No generated contents in this tab.');
});
big('Outline', PanelLeft, toggleOutline);
section('Notes');
big('Footnote', FileDigit, () => insertNote('Footnote'));
big('Next footnote', ArrowDown, visitFootnote);
big('Show notes', BookOpen, manageNotes);
big('Footnote options', Settings2, noteOptionsDialog);
big('Endnote', FilePenLine, () => insertNote('Endnote'));
section('Citations');
big('Citation', TextQuote, sourceManager);
big('Sources', BookMarked, sourceManager);
const citationMenu = big('Citation style', BookOpen, () =>
  menu(
    citationMenu,
    Object.fromEntries(
      ['Numbered', 'Author and year'].map((citationStyle) => [
        citationStyle,
        () => {
          layout({ citationStyle });
          refreshLists(editor, page);
        },
      ]),
    ),
  ),
);
big('Bibliography', BookOpenText, () => {
  if (!page.sources.length) return sourceManager();
  addList('Bibliography', 'Add a source first.');
});
section('Figures');
big('Caption', lineIcons.caption, captionDialog);
big('Table of figures', ListOrdered, () => addList('Figures', 'Insert a caption first.'));
section('Index');
function markEntry(kind: Kind) {
  if (!selection().trim()) return message('Select the entry in the document first.');
  chain().setMark('reference', { kind }).run();
}
big('Mark entry', BookmarkPlus, () => markEntry('Index'));
big('Insert index', List, () => addList('Index', 'Mark index entries first.'));
big('Mark citation', BookMarked, () => markEntry('Authorities'));
big('Table of authorities', Scale, () => addList('Authorities', 'Mark a legal citation first.'));
section('Fields');
big('Update fields', RefreshCw, () => refreshReferences());
section('Field tools');
const codesButton = big('Show field codes', CodeW, () => {
  article.dataset.codes = article.dataset.codes === 'true' ? '' : 'true';
});
states.push(() => codesButton.setAttribute('aria-pressed', String(article.dataset.codes === 'true')));
big('Edit field code', EditCodeW, () => {
  const c = fieldCodeOf(editor);
  if (!c) return message('Click a field or an equation first.');
  textInput(c.label, (v) => { if (!editFieldCode(editor, v, c.pos)) message('This field is locked or the code is empty.'); }, c.value);
});
big('Unlink field', UnlinkW, () => {
  if (!unlinkField(editor)) message('Select an unlocked field or equation first.');
});
big('Lock fields', Lock, () => {
  const n = lockField(editor, true);
  status.textContent = n ? `${n} field${n === 1 ? '' : 's'} locked` : 'No unlocked fields to lock';
});
big('Unlock fields', LockOpen, () => {
  const n = lockField(editor, false);
  status.textContent = n ? `${n} field${n === 1 ? '' : 's'} unlocked` : 'No locked fields to unlock';
});
big('Next field', NextW, () => {
  if (!goToField(editor, 1)) message('This document has no fields or equations.');
});
big('Previous field', PrevW, () => {
  if (!goToField(editor, -1)) message('This document has no fields or equations.');
});
actions.set('References / Update table of figures', () => refreshReferences('Figures'));
actions.set('References / Update index', () => refreshReferences('Index'));
actions.set('References / Update authorities', () => refreshReferences('Authorities'));
actions.set('References / Update bibliography', () => refreshReferences('Bibliography'));
function sourceManager() {
  const box = modal('Sources');
  const inputs = ['Author', 'Title', 'Year'].map((name) => {
    const field = document.createElement('input');
    field.placeholder = name;
    field.setAttribute('aria-label', name);
    return field;
  });
  let editing = -1;
  const submit = button(box, 'Add source', () => {
    if (inputs.some((input) => !input.value.trim())) return message('Enter an author, title and year.');
    const [author, title, year] = inputs.map((field) => field.value.trim());
    const sources = page.sources.slice();
    sources[editing < 0 ? sources.length : editing] = { author, title, year };
    layout({ sources });
    refreshLists(editor, page);
    sourceManager();
  });
  for (const [index, source] of page.sources.entries()) {
    const row = document.createElement('div');
    row.className = 'template-entry';
    box.append(row);
    button(row, 'Cite [' + (index + 1) + '] ' + source.author + ' · ' + source.title, () => {
      dialog.close();
      chain()
        .insertContent({
          type: 'text',
          text: citation(page, index),
          marks: [{ type: 'reference', attrs: { kind: 'Citation', source: index, key: crypto.randomUUID() } }],
        })
        .run();
    });
    button(
      row,
      'Edit source ' + (index + 1),
      () => {
        editing = index;
        [source.author, source.title, source.year].forEach((v, i) => (inputs[i].value = v));
        submit.textContent = 'Save source';
        inputs[0].focus();
      },
      PencilLine,
    );
  }
  box.append(...inputs, submit);
  button(box, 'Free text citation', () => insertNote('Source citation'));
}
tab('Mailings');
let recipients: Row[] = [],
  allRecipients: Row[] = [];
const merge = {
  excluded: new Set<Row>(),
  map: {} as Partial<Record<Standard, string>>,
  address: { ...defaultAddress },
  greeting: { ...defaultGreeting },
  kind: 'Letters',
  index: 0,
};
function resetMerge() {
  merge.excluded = new Set();
  merge.map = {};
  merge.address = { ...defaultAddress };
  merge.greeting = { ...defaultGreeting };
  merge.kind = 'Letters';
  merge.index = 0;
}
/** The recipients that will be merged: filtered, sorted and not unticked in the list. */
const active = () => recipients.filter((r) => !merge.excluded.has(r));
const needRecipients = () => (allRecipients.length ? true : (message('Choose recipients first (Select Recipients).'), false));
const mergeOptions = () => ({ map: merge.map, address: merge.address, greeting: merge.greeting });
function useRecipients(rows: Row[]) {
  recipients = allRecipients = rows;
  merge.excluded = new Set();
  merge.map = autoMatch(Object.keys(rows[0] ?? {}));
  merge.index = 0;
}
function startMerge(kind: string) {
  if (kind === 'Normal document') {
    recipients = allRecipients = [];
    resetMerge();
    return message('Mail merge ended. Your merge fields stay in the text.');
  }
  merge.kind = kind;
  message(kind + ' selected. Choose recipients, insert fields, then use Finish & Merge.');
}
function selectRecipients() {
  const box = modal('Select recipients');
  const input = document.createElement('textarea');
  input.placeholder = 'Paste CSV or tab-separated data, including headings.';
  input.setAttribute('aria-label', 'Recipient data');
  const csv = document.createElement('input');
  csv.type = 'file';
  csv.accept = '.csv,.tsv,.txt';
  csv.setAttribute('aria-label', 'Choose a recipient file');
  csv.onchange = async () => {
    if (csv.files?.[0]) input.value = await csv.files[0].text();
  };
  box.append(csv, input);
  button(box, 'Use recipients', () => {
    const rows = parseRows(input.value);
    if (!rows.length) return message('Check the column names and number of fields in each row.');
    useRecipients(rows);
    dialog.close();
  });
  button(box, 'Type a new list', () => {
    useRecipients([{ 'First Name': '', 'Last Name': '', Address: '', City: '', State: '', 'Postal Code': '', Email: '' }]);
    editRecipients();
  });
}
function editRecipients() {
  if (!needRecipients()) return;
  const box = modal('Edit recipient list');
  const columns = Object.keys(allRecipients[0]);
  const LIMIT = 300;
  const table = document.createElement('table');
  table.className = 'recipient-table';
  const head = table.createTHead().insertRow();
  head.insertCell().textContent = 'Use';
  columns.forEach((c) => (head.insertCell().textContent = c));
  head.insertCell();
  const body = table.createTBody();
  const draft = allRecipients.map((r) => ({ ...r }));
  const keep = new Set(draft.filter((_, i) => !merge.excluded.has(allRecipients[i])));
  function addRow(row: Row) {
    const tr = body.insertRow();
    const use = Object.assign(document.createElement('input'), { type: 'checkbox', checked: keep.has(row) });
    use.setAttribute('aria-label', 'Include this recipient');
    use.onchange = () => (use.checked ? keep.add(row) : keep.delete(row));
    tr.insertCell().append(use);
    for (const c of columns) {
      const input = Object.assign(document.createElement('input'), { value: row[c] ?? '' });
      input.setAttribute('aria-label', c);
      input.oninput = () => (row[c] = input.value);
      tr.insertCell().append(input);
    }
    const remove = Object.assign(document.createElement('button'), { type: 'button', textContent: '×', title: 'Remove this recipient' });
    remove.setAttribute('aria-label', 'Remove this recipient');
    remove.onclick = () => {
      draft.splice(draft.indexOf(row), 1);
      keep.delete(row);
      tr.remove();
    };
    tr.insertCell().append(remove);
  }
  draft.slice(0, LIMIT).forEach(addRow);
  const wrap = document.createElement('div');
  wrap.className = 'recipient-scroll';
  wrap.append(table);
  box.append(wrap);
  if (draft.length > LIMIT) box.append(Object.assign(document.createElement('p'), { textContent: 'Showing the first ' + LIMIT + ' of ' + draft.length + ' recipients. The rest are kept unchanged.' }));
  button(box, 'Add recipient', () => {
    const row = Object.fromEntries(columns.map((c) => [c, '']));
    draft.push(row);
    keep.add(row);
    addRow(row);
  });
  button(box, 'Save list', () => {
    allRecipients = draft;
    recipients = draft;
    merge.excluded = new Set(draft.filter((r) => !keep.has(r)));
    dialog.close();
  });
}
function filterRecipients() {
  if (!needRecipients()) return;
  const box = modal('Filter recipients');
  const columns = Object.keys(allRecipients[0]);
  const join = Object.assign(document.createElement('select'), {});
  ['and', 'or'].forEach((j) => join.add(new Option(j === 'and' ? 'Match all conditions' : 'Match any condition', j)));
  box.append(join);
  const rows: { field: HTMLSelectElement; op: HTMLSelectElement; value: HTMLInputElement }[] = [];
  for (let i = 0; i < 4; i++) {
    const line = document.createElement('div');
    line.className = 'condition';
    const field = document.createElement('select');
    field.add(new Option('(none)', ''));
    columns.forEach((c) => field.add(new Option(c, c)));
    const op = document.createElement('select');
    FILTER_OPS.forEach((o) => op.add(new Option(o, o)));
    const value = Object.assign(document.createElement('input'), { placeholder: 'Value' });
    field.setAttribute('aria-label', 'Field ' + (i + 1));
    op.setAttribute('aria-label', 'Comparison ' + (i + 1));
    value.setAttribute('aria-label', 'Value ' + (i + 1));
    line.append(field, op, value);
    box.append(line);
    rows.push({ field, op, value });
  }
  const count = document.createElement('p');
  count.setAttribute('role', 'status');
  const conditions = () => rows.map((r) => ({ field: r.field.value, op: r.op.value as Condition['op'], value: r.value.value }));
  const result = () => filterRows(allRecipients, conditions(), join.value as 'and' | 'or');
  const update = () => (count.textContent = result().length + ' of ' + allRecipients.length + ' recipients match');
  box.addEventListener('input', update);
  box.addEventListener('change', update);
  box.append(count);
  update();
  button(box, 'Apply filter', () => {
    const found = result();
    if (!found.length) return void (count.textContent = 'No recipients match; the filter was not applied.');
    recipients = found;
    dialog.close();
  });
  button(box, 'Clear filter', () => {
    recipients = allRecipients;
    dialog.close();
  });
}
function sortRecipients() {
  if (!needRecipients()) return;
  const box = modal('Sort recipients');
  const columns = Object.keys(allRecipients[0]);
  const keys = [0, 1, 2].map((i) => {
    const field = document.createElement('select');
    field.add(new Option(i ? 'Then by (none)' : 'Sort by (none)', ''));
    columns.forEach((c) => field.add(new Option(c, c)));
    const dir = document.createElement('select');
    dir.add(new Option('Ascending', 'a'));
    dir.add(new Option('Descending', 'd'));
    field.setAttribute('aria-label', 'Sort key ' + (i + 1));
    dir.setAttribute('aria-label', 'Direction ' + (i + 1));
    const line = document.createElement('div');
    line.className = 'condition';
    line.append(field, dir);
    box.append(line);
    return { field, dir };
  });
  button(box, 'Apply sort', () => {
    recipients = sortRows(recipients, keys.map((k) => ({ field: k.field.value, descending: k.dir.value === 'd' })));
    dialog.close();
  });
  button(box, 'Original order', () => {
    recipients = allRecipients.filter((r) => recipients.includes(r));
    dialog.close();
  });
}
function matchFields() {
  if (!needRecipients()) return;
  const box = modal('Match fields');
  box.append('Tell Writer which column holds each standard field, so the address block and greeting line can use them.');
  const columns = Object.keys(allRecipients[0]);
  const selects = STANDARD_FIELDS.map((std) => {
    const select = document.createElement('select');
    select.add(new Option('(not matched)', ''));
    columns.forEach((c) => select.add(new Option(c, c)));
    select.value = merge.map[std] ?? '';
    const wrap = document.createElement('label');
    wrap.className = 'style-field';
    select.setAttribute('aria-label', std);
    wrap.append(std, select);
    box.append(wrap);
    return [std, select] as const;
  });
  button(box, 'Save', () => {
    merge.map = Object.fromEntries(selects.filter(([, s]) => s.value).map(([std, s]) => [std, s.value]));
    dialog.close();
  });
  button(box, 'Match automatically', () => {
    merge.map = autoMatch(columns);
    matchFields();
  });
}
function insertToken(token: string) {
  chain().insertContent({ type: 'text', text: token }).run();
}
function addressBlockDialog() {
  const box = modal('Insert address block');
  const name = Object.assign(document.createElement('input'), { type: 'checkbox', checked: merge.address.name });
  const company = Object.assign(document.createElement('input'), { type: 'checkbox', checked: merge.address.company });
  const country = selectInput(['Always', 'Only if different from', 'Never'], { always: 'Always', different: 'Only if different from', never: 'Never' }[merge.address.country]);
  const home = Object.assign(document.createElement('input'), { value: merge.address.home, placeholder: 'Your country' });
  labelled(box, 'Insert the recipient’s name', name);
  labelled(box, 'Insert the company name', company);
  labelled(box, 'Country or region', country);
  labelled(box, 'Your country', home);
  const preview = document.createElement('pre');
  preview.className = 'merge-preview';
  box.append(preview);
  const read = (): AddressOptions => ({ name: name.checked, company: company.checked, country: country.value === 'Always' ? 'always' : country.value === 'Never' ? 'never' : 'different', home: home.value });
  const show = () => (preview.textContent = allRecipients.length ? addressBlock(allRecipients[0], merge.map, read()) || 'Match the address fields first (Match Fields).' : 'Choose recipients to see a preview.');
  box.addEventListener('input', show);
  box.addEventListener('change', show);
  show();
  button(box, 'Insert address block', () => {
    merge.address = read();
    dialog.close();
    insertToken('«AddressBlock»');
  });
  button(box, 'Match fields…', matchFields);
}
function greetingDialog() {
  const box = modal('Insert greeting line');
  const salutation = labelled(box, 'Greeting', selectInput(SALUTATIONS, merge.greeting.salutation)) as HTMLSelectElement;
  const format = labelled(box, 'Name format', selectInput(NAME_FORMATS, merge.greeting.format)) as HTMLSelectElement;
  const punctuation = labelled(box, 'Ends with', selectInput([',', ':', '!', '(none)'], merge.greeting.punctuation || '(none)')) as HTMLSelectElement;
  const fallback = labelled(box, 'If there is no name, use', Object.assign(document.createElement('input'), { value: merge.greeting.fallback, maxLength: 40 })) as HTMLInputElement;
  const preview = document.createElement('pre');
  preview.className = 'merge-preview';
  box.append(preview);
  const read = (): GreetingOptions => ({ salutation: salutation.value as GreetingOptions['salutation'], format: format.value as GreetingOptions['format'], punctuation: (punctuation.value === '(none)' ? '' : punctuation.value) as GreetingOptions['punctuation'], fallback: fallback.value.trim() || 'Sir or Madam' });
  const show = () => (preview.textContent = allRecipients.length ? greetingLine(allRecipients[0], merge.map, read()) : 'Choose recipients to see a preview.');
  box.addEventListener('input', show);
  box.addEventListener('change', show);
  show();
  button(box, 'Insert greeting line', () => {
    merge.greeting = read();
    dialog.close();
    insertToken('«GreetingLine»');
  });
}
function rulesDialog(kind: 'if' | 'skip' | 'record' | 'sequence') {
  if (kind === 'record') return insertToken('«MERGEREC»');
  if (kind === 'sequence') return insertToken('«MERGESEQ»');
  if (!needRecipients()) return;
  const box = modal(kind === 'if' ? 'If … Then … Else' : 'Skip record if');
  const columns = Object.keys(allRecipients[0]);
  const field = labelled(box, 'Field', selectInput(columns, columns[0])) as HTMLSelectElement;
  const op = labelled(box, 'Comparison', selectInput(['=', '<>', '<', '>', '<=', '>=', 'contains'], '=')) as HTMLSelectElement;
  const value = labelled(box, 'Compare to', Object.assign(document.createElement('input'), { maxLength: 80 })) as HTMLInputElement;
  const then = kind === 'if' ? (labelled(box, 'Insert this text', Object.assign(document.createElement('input'), { maxLength: 200 })) as HTMLInputElement) : null;
  const otherwise = kind === 'if' ? (labelled(box, 'Otherwise insert this text', Object.assign(document.createElement('input'), { maxLength: 200 })) as HTMLInputElement) : null;
  button(box, 'Insert rule', () => {
    dialog.close();
    insertToken(kind === 'if' ? ruleToken.ifThenElse(field.value, op.value, value.value, then!.value, otherwise!.value) : ruleToken.skipIf(field.value, op.value, value.value));
  });
}
function previewText(index: number) {
  const row = active()[index];
  const c = { row, record: allRecipients.indexOf(row) + 1, sequence: index + 1, ...mergeOptions() };
  return renderText(editor.getText({ blockSeparator: '\n' }), c);
}
function previewResults(focus: 'record' | 'search' = 'record') {
  if (!needRecipients()) return;
  const list = active();
  if (!list.length) return message('Every recipient is unticked. Use Edit Recipient List to include some.');
  const box = modal('Preview results');
  const pre = document.createElement('pre');
  pre.className = 'merge-preview';
  const record = document.createElement('input');
  record.type = 'number';
  record.min = '1';
  record.max = String(list.length);
  record.setAttribute('aria-label', 'Go to record');
  const find = Object.assign(document.createElement('input'), { placeholder: 'Find recipient', type: 'search' });
  find.setAttribute('aria-label', find.placeholder);
  const status = document.createElement('p');
  status.setAttribute('role', 'status');
  box.append(find, status, 'Record ', record, pre);
  function show(next: number) {
    merge.index = Math.max(0, Math.min(list.length - 1, next));
    record.value = String(merge.index + 1);
    const r = previewText(merge.index);
    status.textContent = 'Record ' + record.value + ' of ' + list.length + (r.skip ? ' · this record would be skipped' : '');
    pre.textContent = r.text;
  }
  record.onchange = () => show(record.value && record.validity.valid ? Number(record.value) - 1 : merge.index);
  function seek(start: number) {
    const text = find.value.toLowerCase();
    for (let i = 0; i < list.length; i++) {
      const next = (start + i) % list.length;
      if (Object.values(list[next]).some((v) => v.toLowerCase().includes(text))) return show(next);
    }
    status.textContent = 'No matching recipient.';
  }
  find.oninput = () => seek(0);
  find.onkeydown = (e) => {
    if (e.key === 'Enter') seek(merge.index + 1);
  };
  const nav = document.createElement('div');
  nav.className = 'record-nav';
  box.append(nav);
  button(nav, 'First', () => show(0));
  button(nav, 'Previous', () => show(merge.index - 1));
  button(nav, 'Next', () => show(merge.index + 1));
  button(nav, 'Last', () => show(list.length - 1));
  show(merge.index);
  (focus === 'record' ? record : find).focus();
}
function stepRecord(delta: number) {
  if (!needRecipients()) return;
  const n = active().length;
  if (!n) return;
  merge.index = Math.max(0, Math.min(n - 1, merge.index + delta));
  previewResults();
}
function checkErrors() {
  if (!needRecipients()) return;
  const issues = mergeIssues(editor.getText(), active(), merge.map);
  const box = modal('Check for errors');
  for (const textContent of issues.length ? issues : ['All merge fields have values for ' + active().length + ' recipients.']) box.append(Object.assign(document.createElement('p'), { textContent }));
}
function mergedDocument() {
  const r = mergeToDocument(editor.getJSON(), active(), { ...mergeOptions(), pageBreaks: merge.kind !== 'Directory' });
  if (!r.count) message('Nothing to merge: every record was skipped or unticked.');
  return r;
}
function finishLetters(thenPrint = false) {
  if (!needRecipients()) return;
  const r = mergedDocument();
  if (!r.count) return;
  const note = r.skipped ? ' (' + r.skipped + ' skipped by rules)' : '';
  void switchTo(r.doc, title.value + ' merged', undefined, page).then(() => {
    message('Created ' + r.count + ' merged ' + (merge.kind === 'Directory' ? 'entries' : 'letters') + note + '.');
    if (thenPrint) window.print();
  });
}
function finishEmail() {
  if (!needRecipients()) return;
  const box = modal('Send email messages');
  const columns = Object.keys(allRecipients[0]);
  const to = labelled(box, 'Email address column', selectInput(columns, merge.map.Email ?? columns.find((c) => /mail/i.test(c)) ?? columns[0])) as HTMLSelectElement;
  const subject = labelled(box, 'Subject', Object.assign(document.createElement('input'), { value: title.value, maxLength: 150 })) as HTMLInputElement;
  const list = document.createElement('div');
  list.className = 'style-list';
  box.append(list);
  const draw = () => {
    list.replaceChildren();
    active().forEach((row, i) => {
      const address = (row[to.value] ?? '').trim();
      const line = document.createElement('div');
      line.className = 'style-row';
      line.append(Object.assign(document.createElement('span'), { textContent: address || '(no address)' }));
      const text = previewText(i);
      const open = button(line, 'Open in mail', () => {
        window.location.href = 'mailto:' + encodeURIComponent(address) + '?subject=' + encodeURIComponent(subject.value) + '&body=' + encodeURIComponent(text.text.slice(0, 1800));
      });
      open.disabled = !/^[^@\s]+@[^@\s]+$/.test(address) || text.skip;
      list.append(line);
    });
  };
  to.onchange = draw;
  draw();
  box.append('Each message opens in your mail program, ready to send. Writer never sends mail itself.');
}
function envelopesDialog() {
  const box = modal('Envelopes');
  const delivery = labelled(box, 'Delivery address', Object.assign(document.createElement('textarea'), { rows: 4, value: allRecipients.length ? '«AddressBlock»' : '' })) as HTMLTextAreaElement;
  const returnAddress = labelled(box, 'Return address', Object.assign(document.createElement('textarea'), { rows: 3, value: page.props.author || '' })) as HTMLTextAreaElement;
  const size = labelled(box, 'Envelope size', selectInput(ENVELOPES, 'Envelope 10')) as HTMLSelectElement;
  const note = statusLine(box);
  button(box, 'Create envelopes', () => {
    const text = delivery.value.trim();
    if (!text) return void (note.textContent = 'Type a delivery address or use a merge field.');
    const tokens = /«[^»]+»/.test(text);
    if (tokens && !allRecipients.length) return void (note.textContent = 'The address uses merge fields; choose recipients first.');
    const addresses = tokens ? active().map((row, i) => renderText(text, { row, record: allRecipients.indexOf(row) + 1, sequence: i + 1, ...mergeOptions() }).text) : [text];
    dialog.close();
    void switchTo(envelopesDocument(addresses, returnAddress.value.trim()), 'Envelopes', undefined, { ...page, paper: size.value, landscape: true, columns: 1, pageless: false, margin: 0.4, bottomMargin: 0.4, leftMargin: 0.5, rightMargin: 0.5 });
  });
}
function labelsDialog() {
  const box = modal('Labels');
  const text = labelled(box, 'Label text', Object.assign(document.createElement('textarea'), { rows: 4, value: allRecipients.length ? '«AddressBlock»' : '' })) as HTMLTextAreaElement;
  const product = labelled(box, 'Label layout', selectInput(Object.keys(LABELS), Object.keys(LABELS)[0])) as HTMLSelectElement;
  const same = labelled(box, 'Print a full page of the same label', Object.assign(document.createElement('input'), { type: 'checkbox' })) as HTMLInputElement;
  const note = statusLine(box);
  button(box, 'Create labels', () => {
    const t = text.value.trim();
    if (!t) return void (note.textContent = 'Type the label text or use a merge field.');
    const spec = LABELS[product.value];
    const tokens = /«[^»]+»/.test(t);
    if (tokens && !allRecipients.length) return void (note.textContent = 'The label uses merge fields; choose recipients first.');
    const block = (s: string): JSONContent[] => s.split('\n').map((line) => ({ type: 'paragraph', attrs: { blockStyle: { before: 0, after: 0, firstLine: 0, widows: true } }, content: line ? [{ type: 'text', text: line }] : [] }));
    const records = same.checked ? Array.from({ length: spec.cols * spec.rows }, () => block(t)) : tokens ? active().map((row, i) => block(renderText(t, { row, record: allRecipients.indexOf(row) + 1, sequence: i + 1, ...mergeOptions() }).text)) : [block(t)];
    dialog.close();
    void switchTo(labelsDocument(records, spec), 'Labels', undefined, { ...page, paper: /^(A4|Letter|A5|A3|Legal)$/.test(prefs.defaultPaper) ? prefs.defaultPaper : 'A4', columns: 1, pageless: false, landscape: false, margin: 0.5, bottomMargin: 0.5, leftMargin: 0.4, rightMargin: 0.4 });
  });
}
const startButton: HTMLElement = (() => {
  section('Start mail merge');
  const b: HTMLElement = big('Start Mail Merge', Merge, () =>
    menu(b, Object.fromEntries(['Letters', 'Email messages', 'Directory', 'Normal document'].map((k) => [k === 'Normal document' ? 'Normal Word document' : k, () => startMerge(k)]))),
  );
  return b;
})();
big('Select Recipients', Users, selectRecipients);
small('Edit Recipient List', Settings2, editRecipients);
line();
small('Filter Recipients', ListFilter, filterRecipients);
small('Sort Recipients', ArrowDownAZ, sortRecipients);
section('Create');
big('Envelopes', Mail, envelopesDialog);
big('Labels', Tags, labelsDialog);
section('Write & insert fields');
const highlightButton = big('Highlight Merge Fields', Highlighter, () => setHighlight(editor, !highlightOn(editor)));
states.push(() => highlightButton.setAttribute('aria-pressed', String(highlightOn(editor))));
big('Address Block', MapPin, addressBlockDialog);
big('Greeting Line', UserRound, greetingDialog);
const fieldButton: HTMLElement = big('Insert Merge Field', Braces, () => {
  if (!needRecipients()) return;
  menu(fieldButton, Object.fromEntries(Object.keys(allRecipients[0]).map((f) => [f, () => insertToken('«' + f + '»')])));
});
const rulesButton: HTMLElement = big('Rules', ListTree, () =>
  menu(rulesButton, {
    'If … Then … Else…': () => rulesDialog('if'),
    'Skip Record If…': () => rulesDialog('skip'),
    'Merge Record #': () => rulesDialog('record'),
    'Merge Sequence #': () => rulesDialog('sequence'),
  }),
);
big('Match Fields', ListChecks, matchFields);
section('Preview results');
big('Preview Results', Eye, () => previewResults());
small('Previous Record', ChevronLeft, () => stepRecord(-1));
small('Next Record', ChevronRight, () => stepRecord(1));
line();
small('Find Recipient', Search, () => previewResults('search'));
small('Check for Errors', ListChecks, checkErrors);
actions.set('Mailings / Go to record', previewResults);
section('Finish');
const finishButton: HTMLElement = big('Finish & Merge', Mail, () =>
  menu(finishButton, {
    'Edit individual documents…': () => finishLetters(false),
    'Print documents…': () => finishLetters(true),
    'Send email messages…': finishEmail,
  }),
);
actions.set('Mailings / Print Documents', () => finishLetters(true));
tab('Review');
section('Share');
big('Live editing', Users, collaborate);
section('Proofing');
big('Word count', lineIcons.wordCount, wordCount);
big('Spelling', SpellCheck, () => {
  editor.view.dom.spellcheck = !editor.view.dom.spellcheck;
  message('Browser spellcheck ' + (editor.view.dom.spellcheck ? 'on' : 'off'));
});
big('Language', Languages, () => options('Language'));
big('Thesaurus', BookOpen, thesaurusDialog);
section('Compare');
big('Compare', FileDiff, () => compareFiles(false));
big('Combine', Users, () => compareFiles(true));
section('Protect');
function lockSelection(lock: boolean) {
  if (sharing?.isLive())
    return message('Disconnect before changing locks. Both editors receive existing locks when joining.');
  if (!toggleLock(editor, lock))
    message(
      'Select the text to ' +
        (lock ? 'lock' : 'unlock') +
        ' first. Text locks prevent edits in Writer. Anyone with a local copy can unlock the text.',
    );
}
big('Lock text', Lock, () => lockSelection(true));
big('Unlock text', LockOpen, () => lockSelection(false));
big('Encrypt with password', Lock, () => void protect());
section('Accessibility');
big('Check accessibility', Accessibility, checkAccessibility);
big('Alt text', lineIcons.alt, editAltText);
section('Comments');
big('Add comment', MessageSquarePlus, annotate);
big('Comments', MessageSquare, toggleNotes);
function visitComment(direction: number) {
  const notes = [...comments(editor).values()];
  if (!notes.length) return message('There are no comments in this tab.');
  const { from } = editor.state.selection;
  const index =
    direction > 0 ? notes.findIndex((n) => n.from > from) : notes.map((n) => n.from < from).lastIndexOf(true);
  const next = index >= 0 ? index : direction > 0 ? 0 : notes.length - 1;
  review.hidden = false;
  showNotes();
  chain().setTextSelection(notes[next]).scrollIntoView().run();
  el('notes').children[next]?.scrollIntoView({ block: 'nearest' });
}
function clearComments(resolvedOnly: boolean) {
  const entries = [...comments(editor).values()].filter((note) => !resolvedOnly || note.resolved);
  if (!entries.length) return message('No matching comments in this tab.');
  if (!confirm('Delete ' + entries.length + ' comments from this tab?')) return;
  const tr = editor.state.tr;
  for (const note of entries) tr.removeMark(note.from, note.to, editor.schema.marks.comment);
  editor.view.dispatch(tr);
}
big('Previous comment', ArrowUp, () => visitComment(-1));
big('Next comment', ArrowDown, () => visitComment(1));
const deleteOptions = {
  'Delete resolved comments': () => clearComments(true),
  'Delete all comments in tab': () => clearComments(false),
};
const deleteComments = big('Delete comments', Trash2, () => menu(deleteComments, deleteOptions));
for (const [name, run] of Object.entries(deleteOptions)) actions.set('Review / ' + name, run);
section('Listen');
big('Read aloud', AudioLines, () => {
  if (!window.speechSynthesis) return message('Speech playback is unavailable in this browser.');
  speechSynthesis.cancel();
  const source = selection() || editor.getText();
  const utterance = new SpeechSynthesisUtterance(
    prefs.skipCitations ? source.replace(/\[\d+(?:[,– -]+\d+)*\]/g, '') : source,
  );
  utterance.rate = parseFloat(prefs.speed) || 1;
  if (prefs.language !== 'Automatic') utterance.lang = prefs.language;
  speechSynthesis.speak(utterance);
});
big('Stop', StopCircle, () => window.speechSynthesis?.cancel());
section('Tracking');
big('Track changes', FileDiff, () => {
  mode.value = mode.value === 'Reviewing' ? 'Editing' : 'Reviewing';
  mode.dispatchEvent(new Event('change'));
});
const readOnly = big('Read-only', Eye, () => {
  mode.value = mode.value === 'Viewing' ? 'Editing' : 'Viewing';
  mode.dispatchEvent(new Event('change'));
});
states.push(() => readOnly.setAttribute('aria-pressed', String(mode.value === 'Viewing')));
big('Previous change', ChevronLeft, () => {
  const list = [...edits(editor).values()].reverse();
  const target = list.find((r) => r.from < editor.state.selection.from) ?? list[0];
  if (target) chain().setTextSelection(target).scrollIntoView().run();
  else message('No pending changes.');
});
big('Next change', ChevronRight, () => {
  const list = [...edits(editor).values()];
  const target = list.find((r) => r.from > editor.state.selection.from) ?? list[0];
  if (target) chain().setTextSelection(target).scrollIntoView().run();
  else message('No pending changes.');
});
section('Changes');
big('Accept', Check, () => decide(editor, true, false));
big('Reject', X, () => decide(editor, false, false));
big('Accept all', CheckCheck, () => decide(editor, true, true));
big('Reject all', lineIcons.rejectAll, () => decide(editor, false, true));
section('History');
big('Versions', History, versions);
tab('Outlining');
section('Heading level');
for (const [level, icon] of [
  [1, Heading1],
  [2, Heading2],
  [3, Heading3],
] as const)
  big('Level ' + level, icon, () => chain().setHeading({ level }).run());
big('Body text', CaptionText, () => chain().setParagraph().run());
function levelChange(delta: number) {
  const level = editor.getAttributes('heading').level || 7;
  if (level + delta > 6) chain().setParagraph().run();
  else
    chain()
      .setHeading({ level: Math.max(1, level + delta) as 1 })
      .run();
}
big('Promote', ChevronsUp, () => levelChange(-1));
big('Demote', ChevronsDown, () => levelChange(1));
section('Sections');
for (const [label, icon, delta] of [
  ['Move up', ArrowUp, -1],
  ['Move down', ArrowDown, 1],
] as const)
  big(label, icon, () => {
    if (!moveSection(editor, delta))
      message('Place the cursor in a heading with an adjacent section of the same level.');
  });
big('Headings', PanelLeft, toggleOutline);
section('Sort paragraphs');
for (const [label, icon, down] of [
  ['Ascending', ArrowDownAZ, false],
  ['Descending', ArrowUpAZ, true],
] as const)
  big(label, icon, () => {
    if (!sortParagraphs(editor, down)) message('Select at least two ordinary paragraphs to sort.');
  });
section('Outline tools');
small('Promote to Heading 1', ChevronsUp, () => chain().setHeading({ level: 1 }).run());
small('Demote to Body Text', ChevronsDown, () => chain().setParagraph().run());
line();
small('Expand', Plus, () => setCollapsed(editor, false) || message('Put the cursor in a collapsed heading to expand it.'));
small('Collapse', Minus, () => setCollapsed(editor, true) || message('Put the cursor in a heading to collapse what is under it.'));
line();
const levelButton2: HTMLElement = small('Show Level', ListTree, () =>
  menu(levelButton2, {
    'All levels': () => (setShowLevel(editor, 0), setCollapsed(editor, false, true)),
    ...Object.fromEntries(Array.from({ length: 6 }, (_, i) => ['Level ' + (i + 1), () => setShowLevel(editor, i + 1)])),
  }),
);
const plainButton = small('Show Text Formatting', TypeIcon, () => (article.dataset.outlinePlain = article.dataset.outlinePlain === 'true' ? '' : 'true'));
states.push(() => plainButton.setAttribute('aria-pressed', String(article.dataset.outlinePlain !== 'true')));
line();
const firstLineButton = small('Show First Line Only', AlignLeft, () => setFirstLineOnly(article, article.dataset.firstLine !== 'true'));
states.push(() => firstLineButton.setAttribute('aria-pressed', String(article.dataset.firstLine === 'true')));
small('Close Outline View', X, closeOutline);
tab('Equation');
section('Tools');
big('Edit equation', Sigma, () => equationDialog(editor, modal('Equation'), () => dialog.close()));
section('Conversions');
small('Unicode', Languages, () => convertEquation(toUnicode));
small('LaTeX', FileCode2, () => convertEquation(toLatex));
line();
small('Convert', RefreshCw, () => convertEquation(linearToLatex));
small('Normal Text', TypeIcon, () => convertEquation(normalText));
section('Structures');
for (const group of STRUCTURE_GROUPS) {
  small(group, Sigma, () => void structureGallery(group));
  if (STRUCTURE_GROUPS.indexOf(group) % 3 === 2) line();
}
section('Equation options');
const displayButton = small('Change to Inline / Display', Minus, () => patchEquation({ display: !equationAttrs()?.display }));
states.push(() => displayButton.setAttribute('aria-pressed', String(!!equationAttrs()?.display)));
const justifyButton: HTMLElement = small('Justification', AlignCenter, () =>
  menu(justifyButton, Object.fromEntries(JUSTIFY.map((j) => [j[0].toUpperCase() + j.slice(1), () => patchEquation({ align: j })]))),
);
line();
const numberButton = small('Equation Number (#)', Hash, () => patchEquation({ number: !equationAttrs()?.number, display: true }));
states.push(() => numberButton.setAttribute('aria-pressed', String(!!equationAttrs()?.number)));
small('Structure Commands', Keyboard, equationCommands);
tab('Developer');
section('Fillable fields');
for (const [kind, icon] of [
  ['Text', TextCursorInput],
  ['Checkbox', SquareCheck],
  ['Date', CalendarDays],
  ['Number', FileDigit],
  ['Email', AtSign],
  ['Dropdown', ListFilter],
  ['Combo box', ListChecks],
] as const) {
  big(kind, icon, () => fieldDialog(editor, modal('Add ' + kind.toLowerCase() + ' field'), () => dialog.close(), kind));
}
section('Content controls');
function insertControl(kind: ControlKind) {
  if (kind === 'building') {
    const parts = loadParts();
    if (!parts.length) return message('Save a quick part first (Insert → Quick parts), then add it as a building block control.');
    const box = modal('Building block control');
    for (const part of parts)
      button(box, part.name, () => {
        dialog.close();
        chain().insertContent(controlJson('building', part.name, part.content)).run();
      });
    return;
  }
  chain().insertContent(controlJson(kind)).run();
}
const controlIcons = { rich: TypeIcon, picture: ImageIcon, building: Boxes, repeating: ListPlus } as const;
for (const kind of CONTROL_KINDS) small(kindName(kind) + ' control', controlIcons[kind] ?? TypeIcon, () => insertControl(kind));
small('Add repeating item', Plus, () => {
  const err = addRepeat(editor);
  if (err) message(err);
});
small('Remove repeating item', Minus, () => {
  const err = removeRepeat(editor);
  if (err) message(err);
});
small('Control properties', Settings, () => {
  const c = findControl(editor);
  if (!c) return message('Put the cursor inside a content control first.');
  const box = modal('Content control properties');
  const title = textField(box, 'Title', c.node.attrs.title, 40);
  const tag = textField(box, 'Tag', c.node.attrs.tag, 40);
  const lock = Object.assign(document.createElement('input'), { type: 'checkbox', checked: !!c.node.attrs.locked });
  labelled(box, 'Locked (cannot add or remove items)', lock);
  button(box, 'Apply', () => {
    dialog.close();
    setControlProps(editor, { title: title.value, tag: tag.value, locked: lock.checked });
  });
});
const designButton = small('Design Mode', Eye, () => (article.dataset.designMode = article.dataset.designMode === 'true' ? '' : 'true'));
states.push(() => designButton.setAttribute('aria-pressed', String(article.dataset.designMode === 'true')));
section('Manage');
big('Fields', ClipboardCheck, () => listFields(editor, modal('Document fields'), () => dialog.close()));
big('Properties', Settings, () => {
  if (!editor.isActive('formField')) return message('Select a field using Fields first.');
  const attrs = editor.getAttributes('formField');
  fieldDialog(editor, modal('Field properties'), () => dialog.close(), attrs.kind, attrs);
});
big('Clear values', RemoveFormatting, () => {
  if (!confirm('Clear the values of all fields?')) return;
  const tr = editor.state.tr;
  editor.state.doc.descendants((node, pos) => {
    if (node.type.name === 'formField') tr.setNodeMarkup(pos, undefined, { ...node.attrs, value: '' });
  });
  editor.view.dispatch(tr);
});
big('Check form', ListChecks, () => {
  const invalid = article.querySelectorAll<HTMLInputElement>('.writer-field :invalid');
  message(
    invalid.length
      ? 'Check these fields — ' + Array.from(invalid, (n) => n.getAttribute('aria-label')).join(', ')
      : 'No missing required values or invalid entries.',
  );
});
tab('View');
section('Page display');
big('Document tabs', PanelsTopLeft, toggleOutline);
big('Pageless', RectangleHorizontal, () => layout({ pageless: !page.pageless }));
big('Text width', lineIcons.fitWidth, pageSetup);

section('Views');
big('Focus', Focus, focusMode);
const fullButton = big('Full screen', MaxW, () => void toggleFullscreen().then(() => { for (const f of states) f(); }));
states.push(() => fullButton.setAttribute('aria-pressed', String(!!document.fullscreenElement)));
document.addEventListener('fullscreenchange', () => { for (const f of states) f(); });
let focusFrame = 0;
function positionLineFocus() {
  if (!article.classList.contains('line-focus') || focusFrame) return;
  focusFrame = requestAnimationFrame(() => {
    focusFrame = 0;
    if (!editor || editor.isDestroyed) return;
    const rect = article.getBoundingClientRect();
    const caret = editor.view.coordsAtPos(editor.state.selection.head);
    const scale = Number(article.style.zoom) || 1;
    article.style.setProperty('--line-start', (caret.top - rect.top) / scale - 4 + 'px');
    article.style.setProperty('--line-end', (caret.bottom - rect.top) / scale + 2 + 'px');
  });
}
new ResizeObserver(positionLineFocus).observe(article);
const lineFocus = big('Line focus', ScanLine, () => {
  const enabled = article.classList.toggle('line-focus');
  lineFocus.setAttribute('aria-pressed', String(enabled));
  positionLineFocus();
  editor.commands.focus();
});

big('Navigation pane', PanelLeft, toggleOutline);
const horizontalButton = big('Ruler', Ruler, () => {
  el('ruler').hidden = !el('ruler').hidden;
  horizontalButton.setAttribute('aria-pressed', String(!el('ruler').hidden));
  refreshRuler();
});
horizontalButton.setAttribute('aria-pressed', 'true');
const verticalButton = big('Vertical ruler', Ruler, () => {
  const side = el('vertical-ruler');
  side.hidden = !side.hidden;
  verticalButton.setAttribute('aria-pressed', String(!side.hidden));
  refreshRuler();
});
verticalButton.setAttribute('aria-pressed', 'true');
verticalButton.querySelector('svg')!.style.transform = 'rotate(90deg)';
big('Gridlines', Grid2x2, () => article.classList.toggle('grid'));
section('Page movement');
function setFlow(flow: 'vertical' | 'side') {
  if (flow === 'side' && page.pageless) layout({ pageless: false });
  el('work').dataset.flow = flow === 'side' ? 'side' : '';
  if (flow !== 'side') clearSideWidth(article.querySelector<HTMLElement>('.tiptap'));
  paginate();
  for (const f of states) f();
}
const verticalFlow = big('Vertical', RectangleVertical, () => setFlow('vertical'));
const sideFlow = big('Side to side', RectangleHorizontal, () => setFlow('side'));
states.push(() => {
  verticalFlow.setAttribute('aria-pressed', String(el('work').dataset.flow !== 'side'));
  sideFlow.setAttribute('aria-pressed', String(el('work').dataset.flow === 'side'));
});
big('Multiple pages', LayoutGrid, () => {
  setFlow('side');
  const width = parseFloat(article.style.getPropertyValue('--paper-width')) || 794;
  zoom(zoomForPages(document.querySelector('main')!.clientWidth - 44, width, 2, 60));
});
section('Window');
big('New window', FilesW, () => {
  void save().then(() => {
    if (!window.open(location.pathname + '#doc=' + encodeURIComponent(id), '_blank')) message('Allow pop-ups for this site to open a new window.');
  });
});
const splitButton = big('Split', SplitW, () => {
  if (panes.isOpen && panes.kind === 'split') panes.close();
  else panes.show(editor.getHTML(), (title.value || 'Document') + ' (second view)', 'split');
  for (const f of states) f();
});
states.push(() => splitButton.setAttribute('aria-pressed', String(panes.isOpen && panes.kind === 'split')));
async function listDrafts() {
  const out: Draft[] = [];
  await new Promise<void>((done) => {
    void db.then((d) => {
      const req = d.transaction('drafts').objectStore('drafts').index('updated').openCursor(null, 'prev');
      req.onsuccess = () => {
        const c = req.result;
        if (!c) return done();
        out.push(c.value);
        c.continue();
      };
      req.onerror = () => done();
    });
  });
  return out;
}
function draftHtml(body: JSONContent) {
  const div = document.createElement('div');
  div.append(DOMSerializer.fromSchema(editor.schema).serializeFragment(editor.schema.nodeFromJSON(body).content));
  return div.innerHTML;
}
big('View side by side', Columns2, async () => {
  const box = modal('View side by side');
  box.append('Choose a document to show beside this one. It is read-only here.');
  const drafts = (await listDrafts()).filter((d) => d.id !== id);
  if (!drafts.length) box.append(' You have no other saved documents yet.');
  for (const d of drafts.slice(0, 40))
    button(box, d.title || 'Untitled', () => {
      dialog.close();
      try {
        panes.show(draftHtml(d.body), d.title || 'Untitled', 'other', d.id);
        for (const f of states) f();
      } catch {
        message('That document could not be shown.');
      }
    });
});
const syncButton = big('Synchronous scrolling', SyncW, () => {
  panes.setSync(!panes.sync);
  for (const f of states) f();
});
states.push(() => syncButton.setAttribute('aria-pressed', String(panes.sync)));
big('Arrange all', LayoutGrid, () => {
  if (!panes.isOpen) return message('Open a second window first (Split or View side by side).');
  panes.setArrange(panes.arrange === 'row' ? 'column' : 'row');
  status.textContent = panes.arrange === 'row' ? 'Windows side by side' : 'Windows stacked';
});
big('Switch windows', SwapW, () => {
  if (!panes.isOpen) return message('Open a second window first (Split or View side by side).');
  panes.swap();
});
section('Read mode');
let readWidth: ReadWidth = 'Default';
let readLayout: (typeof READ_LAYOUTS)[number] = 'Paper';
const syncReading = () => {
  el('work').dataset.reading = String(mode.value === 'Viewing');
  el('work').style.setProperty('--read-width', READ_WIDTHS[readWidth] + 'px');
  el('work').dataset.readLayout = readLayout;
};
mode.addEventListener('change', syncReading);
const readWidthMenu = big('Column width', lineIcons.fitWidth, () =>
  menu(
    readWidthMenu,
    Object.fromEntries(
      (Object.keys(READ_WIDTHS) as ReadWidth[]).map((k) => [(readWidth === k ? '✓ ' : '') + k, () => ((readWidth = cleanReadWidth(k)), syncReading(), mode.value !== 'Viewing' && message('Column width applies in read mode (Review > Read-only).'))]),
    ),
  ),
);
const readLayoutMenu = big('Layout', Columns2, () =>
  menu(
    readLayoutMenu,
    Object.fromEntries(READ_LAYOUTS.map((k) => [(readLayout === k ? '✓ ' : '') + (k === 'Paper' ? 'Paper layout' : 'Reading columns'), () => ((readLayout = cleanReadLayout(k)), syncReading(), mode.value !== 'Viewing' && message('Layout applies in read mode (Review > Read-only).'))])),
  ),
);
section('Zoom');
function zoom(value: number) {
  const n = Math.min(250, Math.max(25, value));
  article.style.zoom = String(n / 100);
  refreshRuler();
  paginate();
  slider.value = String(n);
  percent.textContent = n + '%';
}
const zoomBox = el('zoom'),
  slider = document.createElement('input'),
  percent = document.createElement('span');
slider.type = 'range';
slider.min = '25';
slider.max = '250';
slider.setAttribute('aria-label', 'Zoom');
slider.oninput = () => zoom(+slider.value);
button(zoomBox, 'Zoom out', () => zoom(+slider.value - 10), Minus);
zoomBox.append(slider);
button(zoomBox, 'Zoom in', () => zoom(+slider.value + 10), Plus);
zoomBox.append(percent);
actions.set('View / Zoom in', () => zoom(+slider.value + 10));
actions.set('View / Zoom out', () => zoom(+slider.value - 10));
zoom(100);
big('100%', lineIcons.resetZoom, () => zoom(100));
big('Go to page', FileSearch, goToPage);
big('One page', RectangleVertical, () => {
  if (page.pageless) layout({ pageless: false });
  const viewport = document.querySelector('main')!;
  const width = parseFloat(article.style.getPropertyValue('--paper-width'));
  const height = parseFloat(article.style.getPropertyValue('--paper-height'));
  zoom(
    Math.floor(
      Math.min((viewport.clientWidth - 44) / width, (viewport.clientHeight - el('ruler').offsetHeight - 30) / height) *
        100,
    ),
  );
  editor.commands.scrollIntoView();
});
big('Page width', lineIcons.fitWidth, () =>
  zoom(
    Math.round(
      ((document.querySelector('main')!.clientWidth - 44) /
        parseFloat(article.style.getPropertyValue('--paper-width'))) *
        100,
    ),
  ),
);
section('Help');
big('Keyboard shortcuts', Keyboard, shortcuts);
const personal = personalize(tabs, actions, modal, () => dialog.close());
section('Customize');
big('Customize ribbon', PanelTopOpen, personal.ribbon);
big('Customize keyboard', Keyboard, personal.keyboard);
section('Macros');
big('Record macro', CircleDot, personal.record);
big('Macros', ListVideo, personal.library);
tab('Header & Footer');
section('Header and footer');
function hfField(label: string, kind: HFKind) {
  const wrap = document.createElement('label');
  wrap.style.cssText = 'display:flex;flex-direction:column;gap:2px;font-size:11px';
  const input = document.createElement('input');
  input.type = 'text';
  input.maxLength = 200;
  input.style.width = '230px';
  input.setAttribute('aria-label', label);
  input.oninput = () => {
    const r = writeText(sections.all, sections.index, kind, page[kind], input.value);
    if (r.base !== page[kind]) layout({ [kind]: r.base });
    else {
      applyHeaderFooter();
      changed();
    }
  };
  wrap.append(label, input);
  row.append(wrap);
  hfInputs[kind] = input;
}
hfField('Header text', 'header');
line();
hfField('Footer text', 'footer');
section('Navigation');
big('Go to header', PanelTop, () => hfInputs.header.focus());
big('Go to footer', PanelBottom, () => hfInputs.footer.focus());
big('Previous section', ChevronLeft, () => goSection(-1));
big('Next section', ChevronRight, () => goSection(1));
const linkButton = big('Link to previous', Link2Icon, () => {
  if (sections.index === 0) return message('The first section has no previous section to link to.');
  const linked = isLinked(sections.all, sections.index, 'header') && isLinked(sections.all, sections.index, 'footer');
  for (const kind of ['header', 'footer'] as const) setLinked(sections.all, sections.index, kind, !linked, page[kind]);
  applyHeaderFooter();
  changed();
  for (const f of states) f();
});
states.push(() => linkButton.setAttribute('aria-pressed', String(sections.index > 0 && isLinked(sections.all, sections.index, 'header') && isLinked(sections.all, sections.index, 'footer'))));
hfStatus = Object.assign(document.createElement('div'), { id: 'hfStatus' });
hfStatus.style.cssText = 'font-size:11px;opacity:.8;padding:2px 6px';
group.append(hfStatus);
section('Position');
for (const [label, key] of [['Header from top (in)', 'headerTop'], ['Footer from bottom (in)', 'footerBottom']] as const) {
  const wrap = document.createElement('label');
  wrap.style.cssText = 'display:flex;flex-direction:column;gap:2px;font-size:11px';
  const input = Object.assign(document.createElement('input'), { type: 'number', min: '0.1', max: '2', step: '0.05', placeholder: 'Auto' });
  input.style.width = '90px';
  input.setAttribute('aria-label', label);
  input.value = page[key] ? String(page[key]) : '';
  input.onchange = () => layout({ [key]: cleanOffset(input.value) });
  states.push(() => { if (document.activeElement !== input) input.value = page[key] ? String(page[key]) : ''; });
  wrap.append(label, input);
  row.append(wrap);
  line();
}
section('Options');
const hfNumbers = big('Page number', Hash, pageNumbers);
states.push(() => hfNumbers.setAttribute('aria-pressed', String(page.numbered)));
const hfFirst = big('Different first page', FilePenLine, () => layout({ differentFirst: !page.differentFirst }));
states.push(() => hfFirst.setAttribute('aria-pressed', String(page.differentFirst)));
const hfEven = big('Different odd and even', FilePenLine, () => layout({ differentEven: !page.differentEven }));
states.push(() => hfEven.setAttribute('aria-pressed', String(page.differentEven)));
section('Close');
big('Close header and footer', X, closeHeaderFooter);
tab('Table Layout');
section('Rows & columns');
big('Above', lineIcons.above, () => chain().addRowBefore().run());
big('Below', lineIcons.below, () => chain().addRowAfter().run());
big('Before', lineIcons.before, () => chain().addColumnBefore().run());
big('After', lineIcons.after, () => chain().addColumnAfter().run());
section('Cells');
big('Merge cells', TableCellsMerge, () => chain().mergeCells().run());
big('Split cell', TableCellsSplit, () => chain().splitCell().run());
big('Header row', PanelTop, () => chain().toggleHeaderRow().run());
big('Header column', PanelLeft, () => chain().toggleHeaderColumn().run());
section('Cell size');
const fitButton: HTMLElement = small('AutoFit', Maximize2, () =>
  menu(fitButton, { 'AutoFit to window': () => autoFit('window'), 'AutoFit to contents': () => autoFit('contents'), 'Fixed column width': () => autoFit('fixed') }),
);
small('Row height', MoveVertical, rowHeightDialog);
line();
small('Column width', MoveHorizontal, columnWidthDialog);
small('Cell margins', Frame, cellMarginsDialog);
line();
small('Distribute rows', Rows3, () => distribute('rows'));
small('Distribute columns', Columns2, () => distribute('columns'));
section('Table tools');
small('Split table', Split, () => {
  const err = splitTable(editor);
  if (err) message(err);
});
const deleteCellsButton: HTMLElement = small('Delete cells', Eraser, () =>
  menu(deleteCellsButton, { 'Delete row': () => chain().deleteRow().run(), 'Delete column': () => chain().deleteColumn().run(), 'Delete table': () => chain().deleteTable().run() }),
);
line();
const gridButton = small('View gridlines', Grid3x3, () => {
  gridlines = !gridlines;
  article.classList.toggle('show-grid', gridlines);
});
states.push(() => gridButton.setAttribute('aria-pressed', String(gridlines)));
section('Select');
small('Select table', TableProperties, () => {
  const { $from } = editor.state.selection;
  for (let depth = $from.depth; depth > 0; depth--)
    if ($from.node(depth).type.name === 'table') {
      chain().setNodeSelection($from.before(depth)).run();
      return;
    }
});
line();
small('Select row', Rows3, () => selectTablePart(editor, 'row'));
small('Select column', Columns2, () => selectTablePart(editor, 'column'));
line();
small('Select cell', SquareDashed, () => selectTablePart(editor, 'cell'));
section('Delete');
small('Delete row', lineIcons.removeRow, () => chain().deleteRow().run());
line();
small('Delete column', lineIcons.removeColumn, () => chain().deleteColumn().run());
line();
small('Delete table', Trash2, () => chain().deleteTable().run());
section('Data');
big('Table to text', WrapText, () => {
  const { $from } = editor.state.selection;
  for (let depth = $from.depth; depth > 0; depth--) {
    const table = $from.node(depth);
    if (table.type.name !== 'table') continue;
    const converted: JSONContent[] = [];
    table.forEach((row) => {
      const values: string[] = [];
      row.forEach((cell) => values.push(cell.textContent));
      const text = values.join('\t');
      converted.push({ type: 'paragraph', content: text ? [{ type: 'text', text }] : [] });
    });
    chain()
      .insertContentAt({ from: $from.before(depth), to: $from.after(depth) }, converted)
      .run();
    return;
  }
});
section('Vertical alignment');
for (const [name, value, icon] of [
  ['Top', 'top', AlignVerticalJustifyStart],
  ['Middle', 'middle', AlignVerticalJustifyCenter],
  ['Bottom', 'bottom', AlignVerticalJustifyEnd],
] as const)
  small(name, icon, () => chain().setCellAttribute('vertical', value).run());
section('Formulas');
big('Calculate', Sigma, () => {
  const n = calculateTable(editor);
  status.textContent = n < 0 ? 'Click inside a table first' : n ? `${n} formula${n === 1 ? '' : 's'} calculated` : 'No formulas found. Type one such as =SUM(B2:B5) in a cell.';
});
big('Show formulas', CodeW, () => {
  const n = calculateTable(editor, true);
  status.textContent = n < 0 ? 'Click inside a table first' : n ? 'Showing formulas. Press Calculate to see the results again.' : 'No formulas in this table';
});
tab('Table Design');
section('Style');
for (const [label, look, icon] of [
  ['Plain', 'plain', Table],
  ['Banded rows', 'bands', Rows3],
  ['Accent', 'accent', PaintBucket],
  ['Ledger', 'ledger', Grid3x3],
] as const)
  big(label, icon, () => chain().updateAttributes('table', { look }).run());
section('Borders');
for (const [label, edges, icon] of [
  ['All borders', 'all', Grid3x3],
  ['Horizontal', 'horizontal', Rows3],
  ['No borders', 'none', SquareDashed],
] as const)
  big(label, icon, () => chain().updateAttributes('table', { edges }).run());
big('Border painter', Paintbrush, borderPainter);
section('My styles');
const myStyles: HTMLElement = small('Apply table style', Table, () =>
  pickTableStyle(myStyles, (n) => setTableAttrs(editor, { look: styleLook(n) }), 'Create a table style first (New table style).'),
);
small('New table style', SquarePlus, () => tableStyleDialog());
line();
const editTableStyle: HTMLElement = small('Modify table style', Paintbrush, () => pickTableStyle(editTableStyle, (n) => tableStyleDialog(n)));
const removeTableStyle: HTMLElement = small('Delete table style', Trash2, () => pickTableStyle(removeTableStyle, deleteTableStyle));
section('Cell');
big('Shading', PaintBucket, () => {
  const box = modal('Cell shading'),
    color = document.createElement('input');
  color.type = 'color';
  color.value = '#f8e1ba';
  box.append(color);
  button(box, 'Apply', () => {
    dialog.close();
    chain().setCellAttribute('shade', color.value).run();
  });
  button(box, 'Clear', () => {
    dialog.close();
    chain().setCellAttribute('shade', null).run();
  });
});
function wrapTools(compact = false) {
  for (const [name, wrap, icon] of [
    ['In line', 'inline', AlignJustify],
    ['Float left', 'left', AlignLeft],
    ['Centre', 'center', AlignCenter],
    ['Float right', 'right', AlignRight],
  ] as const) {
    tool(name, icon, () => chain().updateAttributes('image', { wrap }).run(), () => editor.getAttributes('image').wrap === wrap, compact ? 'small' : 'big');
    if (compact && wrap === 'left') line();
  }
}
function turnTools() {
  small('Rotate left', RotateCcw, () => rotateBy(-90));
  small('Rotate right', RotateCw, () => rotateBy(90));
  line();
  small('Rotation', RefreshCw, rotationDialog);
  small('Flip horizontal', FlipHorizontal2, () => {
    const a = needPicture();
    if (a) chain().updateAttributes('image', { flipH: !a.flipH }).run();
  });
  line();
  small('Flip vertical', FlipVertical2, () => {
    const a = needPicture();
    if (a) chain().updateAttributes('image', { flipV: !a.flipV }).run();
  });
}
function editAltText() {
  if (!editor.isActive('image')) return message('Select a picture first.');
  textInput('Alt text', (alt) => chain().updateAttributes('image', { alt }).run(), editor.getAttributes('image').alt || '');
}
function adjustments() {
  if (needPicture('picture'))
    void photoDialog(editor, modal('Picture adjustments'), () => dialog.close()).catch(() => message('Could not load this picture.'));
}
tab('Picture Format');
section('Adjust');
big('Corrections', SlidersHorizontal, adjustments);
big('Crop & rotate', Crop, adjustments);
const recolour: HTMLElement = small('Color', Palette, () =>
  menu(recolour, Object.fromEntries(Object.entries(RECOLORS).map(([name, filter]) => [name, () => void bakePicture('Recolour', { filter })]))),
);
small('Transparency', Droplets, transparencyDialog);
line();
const cropRatio: HTMLElement = small('Crop to shape', Crop, () =>
  menu(cropRatio, Object.fromEntries(Object.entries(CROP_RATIOS).map(([name, ratio]) => [name, () => void bakePicture('Crop', { ratio })]))),
);
small('Make colour transparent', Eraser, keyColorDialog);
line();
small('Change picture', ImagePlus, changePicture);
small('Compress pictures', Minimize2, compressPictures);
line();
small('Reset picture', RotateCcw, () => {
  const a = editor.getAttributes('image');
  if (a.original) chain().updateAttributes('image', { src: a.original, original: null }).run();
  else message('This picture has not been changed.');
});
small('Edit graphic', Network, () =>
  editor.getAttributes('image').ink ? draw('Edit drawing') : graphicDialog(editor, modal('Edit graphic'), () => dialog.close(), 'Edit'),
);
section('Picture styles');
const frames: HTMLElement = small('Picture styles', ImageIcon, () =>
  menu(frames, Object.fromEntries(Object.entries(frameButtons).map(([k, label]) => [label, () => needPicture() && chain().updateAttributes('image', { frame: k }).run()]))),
);
small('Picture border', Square, pictureBorder);
section('Arrange');
wrapTools(true);
section('Rotate');
turnTools();
section('Size');
for (const width of [160, 320, 480, 640]) {
  small(width + ' px', lineIcons.pictureWidth, () => chain().updateAttributes('image', { width, height: null }).run());
  if (width === 320) line();
}
line();
small('Reset size', RotateCcw, () => chain().updateAttributes('image', { width: null, height: null }).run());
small('Alt text', lineIcons.alt, editAltText);
small('Remove picture', Trash2, () => chain().deleteSelection().run());

function artPatch(patch: (art: Art) => Record<string, unknown>) {
  const a = needPicture('shape');
  const art = a && cleanArt(a.shape);
  if (!art) return;
  if (art.type === 'icon') return void iconDialog(art);
  const next = cleanArt({ ...art, ...patch(art) })!;
  replaceArt(next, artSvg(next)!);
}
tab('Chart Design');
section('Type');
const chartType = graphicTools('chart');
big('Change chart type', ChartColumn, () => {
  const g = chartType.need();
  if (!g) return;
  const box = modal('Change chart type');
  const sel = labelled(box, 'Chart type', selectInput(CHARTS, g.kind)) as HTMLSelectElement;
  button(box, 'Apply', () => (dialog.close(), chartType.fix(applyGraphic(editor, { kind: sel.value }))));
});
section('Data');
big('Edit data', Table, () => {
  const g = chartType.need();
  if (!g) return;
  const box = modal('Edit chart data');
  const data = Object.assign(document.createElement('textarea'), { value: g.data, rows: 8 });
  labelled(box, 'One label and value per line, such as North, 48', data);
  const note = statusLine(box);
  button(box, 'Apply', () => {
    const r = applyGraphic(editor, { data: data.value });
    if (r) note.textContent = r;
    else dialog.close();
  });
});
section('Chart layouts');
big('Chart title', TypeIcon, () => {
  const g = chartType.need();
  if (g) textInput('Chart title', (t) => chartType.fix(applyGraphic(editor, { title: t.trim() })), g.title);
});
big('Legend', List, () => {
  const g = chartType.need();
  if (g) chartType.fix(applyGraphic(editor, { legend: !g.legend }));
});
big('Data labels', Hash, () => {
  const g = chartType.need();
  if (g) chartType.fix(applyGraphic(editor, { labels: !g.labels }));
});
section('Colours');
const chartColors = big('Change colours', Palette, () => {
  const g = chartType.need();
  if (!g) return;
  const items: Record<string, () => unknown> = {};
  for (const [name, hex] of Object.entries(PALETTES)) items[name] = () => chartType.fix(applyGraphic(editor, { color: hex }));
  menu(chartColors, items);
});
tab('SmartArt Design');
section('Create graphic');
const smart = graphicTools('diagram');
big('Add shape', Plus, () => {
  const g = smart.need();
  if (g) smart.fix(applyGraphic(editor, { data: addStage(g.data) }));
});
big('Text pane', ListOrdered, () => {
  const g = smart.need();
  if (!g) return;
  const box = modal('Text pane');
  const data = Object.assign(document.createElement('textarea'), { value: g.data, rows: 8 });
  labelled(box, 'One item per line', data);
  const note = statusLine(box);
  button(box, 'Apply', () => {
    const r = applyGraphic(editor, { data: data.value });
    if (r) note.textContent = r;
    else dialog.close();
  });
});
section('Layouts');
const smartLayouts = big('Layouts', Network, () => {
  const g = smart.need();
  if (!g) return;
  const items: Record<string, () => unknown> = {};
  for (const name of DIAGRAMS) items[name + (g.kind === name ? ' ✓' : '')] = () => smart.fix(applyGraphic(editor, { kind: name }));
  menu(smartLayouts, items);
});
section('SmartArt styles');
const smartColors = big('Change colors', Palette, () => {
  const g = smart.need();
  if (!g) return;
  const items: Record<string, () => unknown> = {};
  for (const [name, hex] of Object.entries(PALETTES)) items[name] = () => smart.fix(applyGraphic(editor, { color: hex }));
  menu(smartColors, items);
});
section('Reset');
big('Reset graphic', RotateCcw, () => {
  if (smart.need()) smart.fix(resetGraphic(editor));
});
tab('Shape Format');
section('Shape');
big('Format shape', Shapes, formatArt);
small('Shape fill', PaintBucket, () => {
  const a = needPicture('shape');
  const art = a && cleanArt(a.shape);
  if (!art || art.type === 'icon') return art ? void iconDialog(art) : undefined;
  const box = modal('Shape fill');
  const colour = labelled(box, 'Colour', colorInput(art.type === 'shape' ? art.fill || '#2f7fb5' : art.color)) as HTMLInputElement;
  button(box, 'Apply', () => {
    dialog.close();
    artPatch((x) => (x.type === 'shape' ? { fill: colour.value, fill2: '' } : { color: colour.value }));
  });
  if (art.type === 'shape') button(box, 'No fill', () => (dialog.close(), artPatch(() => ({ fill: '', fill2: '' }))));
});
small('Shape outline', Square, () => {
  const a = needPicture('shape');
  const art = a && cleanArt(a.shape);
  if (!art || art.type !== 'shape') return art ? message('WordArt and icons are coloured with Shape fill.') : undefined;
  const box = modal('Shape outline');
  const colour = labelled(box, 'Colour', colorInput(art.stroke || '#1b4965')) as HTMLInputElement;
  const weight = labelled(box, 'Width (px)', numberInput(art.strokeWidth, 0, 24, 0.5)) as HTMLInputElement;
  button(box, 'Apply', () => (dialog.close(), artPatch(() => ({ stroke: colour.value, strokeWidth: weight.value }))));
  button(box, 'No outline', () => (dialog.close(), artPatch(() => ({ stroke: '' }))));
});
line();
small('Edit text', TypeIcon, () => {
  const a = needPicture('shape');
  const art = a && cleanArt(a.shape);
  if (!art || art.type === 'icon') return art ? message('Icons have no text.') : undefined;
  textInput('Shape text', (t) => artPatch(() => ({ text: t })), art.text);
});
small('Align text', AlignCenter, () => {
  const a = needPicture('shape');
  const art = a && cleanArt(a.shape);
  if (!art || art.type !== 'shape') return art ? message('Only shapes have text to align. Use WordArt text effects for WordArt.') : undefined;
  const box = modal('Align text in shape');
  const h = labelled(box, 'Across', selectInput([...H_ALIGNS], art.hAlign ?? 'center')) as HTMLSelectElement;
  const v = labelled(box, 'Down', selectInput([...V_ALIGNS], art.vAlign ?? 'middle')) as HTMLSelectElement;
  button(box, 'Apply', () => (dialog.close(), artPatch(() => ({ hAlign: h.value, vAlign: v.value }))));
});
const transformAnchor = small('Text effects: transform', TypeIcon, () => {
  const a = needPicture('shape');
  const art = a && cleanArt(a.shape);
  if (!art || art.type !== 'wordart') return art ? message('Transforms work on WordArt. Insert WordArt from the Insert tab.') : undefined;
  const items: Record<string, () => unknown> = {};
  for (const name of WORDART_TRANSFORMS) items[name + ((art.transform ?? 'None') === name ? ' ✓' : '')] = () => artPatch(() => ({ transform: name }));
  menu(transformAnchor, items);
});
small('Create link', Link, () => {
  if (!needPicture('shape')) return;
  textInput(
    'Link address (leave blank to remove)',
    (url) => {
      const v = url.trim();
      if (!v) return void chain().updateAttributes('image', { link: null }).run();
      if (!cleanLink(v)) return message('Use an https, http or mailto link.');
      chain().updateAttributes('image', { link: cleanLink(v) }).run();
      status.textContent = 'Link added to the shape. Ctrl or Cmd and click it to open.';
    },
    editor.getAttributes('image').link || 'https://',
  );
});
section('Arrange');
wrapTools(true);
section('Rotate');
turnTools();
section('Alt text');
small('Alt text', lineIcons.alt, editAltText);
small('Delete shape', Trash2, () => chain().deleteSelection().run());
document.addEventListener('click', (e) => {
  const img = (e.target as HTMLElement | null)?.closest?.('.tiptap img[data-link]');
  const href = img && cleanLink(img.getAttribute('data-link'));
  if (href && (e.ctrlKey || e.metaKey || !editor.isEditable)) window.open(href, '_blank', 'noopener,noreferrer');
});
personal.initialize();
const overflow = ribbonOverflow(bar);
selectTab('Home');
document.addEventListener('keydown', (e) => {
  if (dialog.open || leave.open) return;
  if (!backstage.hidden) {
    if (e.key === 'Escape') returnToEditor();
    return;
  }
  if (editor.isEditable && editor.view.hasFocus() && personal.runKey(e)) return;
  if ((e.key === 'Backspace' || e.key === 'Delete') && pageInk.remove()) {
    e.preventDefault();
    return;
  }
  if (pageInk.active() && e.key === 'Escape') {
    pageInk.choose('');
    editor.view.focus();
    return;
  }
  if (pageInk.active() && (e.ctrlKey || e.metaKey) && ['z', 'y'].includes(e.key.toLowerCase())) {
    e.preventDefault();
    if (e.shiftKey || e.key.toLowerCase() === 'y') editor.commands.redo();
    else editor.commands.undo();
    return;
  }
  if (e.altKey && e.key === '/' && mode.value !== 'Viewing') {
    e.preventDefault();
    commandSearch();
    return;
  }
  const key = e.key.toLowerCase();
  if ((e.ctrlKey || e.metaKey) && key === '\\' && editor.isEditable && editor.view.hasFocus()) {
    e.preventDefault();
    applyFormat(editor, []);
    return;
  }
  if (e.ctrlKey || e.metaKey) {
    if (key === '/' || (key === 'c' && e.shiftKey && !e.altKey)) {
      e.preventDefault();
      if (key === '/') shortcuts();
      else wordCount();
      return;
    }
    if (key === 'g' && search.hidden) {
      e.preventDefault();
      goToPage();
      return;
    }
    if (key === 'g' && !search.hidden) {
      e.preventDefault();
      locate(e.shiftKey ? -1 : 1);
      return;
    }
    if (
      e.altKey &&
      (key === 'c' || key === 'v') &&
      editor.isEditable &&
      editor.view.hasFocus() &&
      !e.getModifierState('AltGraph')
    ) {
      e.preventDefault();
      if (key === 'c') copyFormatting();
      else pasteFormatting();
      return;
    }
    if (key === 'f' || key === 'h') {
      e.preventDefault();
      find();
      return;
    }
    if (e.altKey && key === 'm' && mode.value !== 'Viewing') {
      e.preventDefault();
      annotate();
      return;
    }
  }
  if (e.key === 'Escape' && !search.hidden) {
    el('dismiss').click();
    return;
  }
  if (e.key === 'Escape') {
    popup.remove();
    if (article.classList.contains('line-focus')) lineFocus.click();
    if (document.body.classList.contains('focus')) focusMode();
  }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
    e.preventDefault();
    void saveNow();
  }
});
mount();
applyPreferences(prefs);
function sharedAppearance(){
  try{
    const s=JSON.parse(localStorage.getItem('dataprep:appSettings')||'{}');
    const font=['Arial','Verdana','Georgia','Times New Roman','Courier New'].includes(s.writerFont)?s.writerFont:'';
    document.documentElement.style.setProperty('--cf-document-font',font);
    document.documentElement.dataset.a11yMotion=s.a11yReduceMotion?'reduce':'';
    if (s.a11yHighContrast) document.documentElement.dataset.a11yContrast = 'high';
    else delete document.documentElement.dataset.a11yContrast;
    document.documentElement.dataset.accent = s.accent || 'amber';
    document.documentElement.style.setProperty('--cf-host-scale',s.a11yFontScale==='lg'?'1.14':s.a11yFontScale==='sm'?'.93':'1');
  }catch{}
}
sharedAppearance();
window.addEventListener('storage',e=>{
  if(e.key==='cf-writer-preferences-v1')applyPreferences(readPreferences());
  if(e.key==='dataprep:appSettings')sharedAppearance();
});
import {takeFile} from './home/transfer';
const incomingDocument=takeFile('word');
if(incomingDocument){
  returnToEditor();
  const transfer=new DataTransfer();
  transfer.items.add(incomingDocument);
  const openInput=el<HTMLInputElement>('open');
  openInput.files=transfer.files;
  openInput.dispatchEvent(new Event('change'));
}
else if (prefs.start) void library();
else returnToEditor();
db.catch(() => (status.textContent = 'Storage unavailable'));
// A second window can be opened on one document by adding #doc=<id> to the address.
void (async () => {
  const m = /^#doc=([\w-]{8,64})$/.exec(location.hash);
  if (!m) return;
  try {
    const d: Draft | undefined = await new Promise((done, fail) => {
      void db.then((x) => {
        const req = x.transaction('drafts').objectStore('drafts').get(m[1]);
        req.onsuccess = () => done(req.result);
        req.onerror = () => fail();
      });
    });
    if (d) await switchTo(d.body, d.title, d);
  } catch {
    /* the draft may have been deleted: stay where we are */
  }
  history.replaceState(null, '', location.pathname);
})();
