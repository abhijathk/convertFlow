# convertFlow Writer
## 01 / Project brief

## Current implementation

Writer is a standalone browser editor built with TypeScript, Tiptap and ProseMirror. WordCraft serves as the interface and capability reference. The running app has no dependency on its binary, source code, command interface or host messages. The original files remain on disk for comparison.

```text
convertFlow shell
    |
    +-- first activation of Word Editor
          |
          +-- /writer/   File home, recent drafts and templates
                |
                +-- ribbon and command search
                |     |
                |     +-- Tiptap commands / ProseMirror transactions
                |           |
                |           +-- editor DOM + page preview layer
                |           +-- comments + tracked text revisions
                |           +-- IndexedDB drafts and named versions
                |
                +-- import or export on demand
                      |
                      +-- Writer DOCX -> XML reader -> editor JSON
                      +-- other DOCX  -> Mammoth -> sanitized HTML
                      +-- editor JSON -> docx -> Word download
                      +-- HTML / TXT / browser print
```

### Code boundaries

- `src/components/WordEditorTab.svelte` mounts the Writer route on first activation and forwards theme changes.
- `src/pages/writer.astro` and `src/styles/writer.css` define the File page, toolbar, document surface and panels.
- `src/lib/writer.ts` builds ribbon groups and routes selections, file events, shortcuts and storage transactions. Save checks the previous draft revision before writing to avoid silently replacing work from another tab.
- `writer-icons.ts` adds action-specific vector paths to the Lucide icon set. Outline controls use a 24-unit grid, rounded caps and joins. Smaller controls use a heavier stroke than the large ribbon buttons.
- writer-live.ts loads on request. The host sends a snapshot of the current tab over an ordered WebRTC data channel and sequences ProseMirror steps. A stale guest batch is rebased against the intervening host changes and retried. Disconnecting unloads the collaboration plugin. Page settings and source metadata stay local.
- writer-lock.ts guards marked passages against accidental changes. People who have a local copy can remove these marks.
- writer-personal.ts stores ribbon visibility, keyboard assignments and an allowlisted sequence of formatting actions in browser storage.
- writer-references.ts manages citations, generated lists and note markers. Writer stores generated blocks in local drafts. Word export writes ordinary paragraphs for the lists and native footnote and endnote references for notes.
- `writer-review.ts` and `writer-marks.ts` implement review annotations, find and replace, paragraph formatting, text revisions and review decisions.
- `writer-pages.ts` measures top-level blocks and inserts page spacing through a screen-only stylesheet. Header and footer previews stay outside the editable document.
- `writer-extras.ts` handles dictation and local CSV mail merge. Dictation requires user activation and may use a browser speech service.
- `writer-tabs.ts` keeps one editing state per open tab. Undo and redo stay in memory. Drafts, named versions, copies and personal templates retain each tab and the active index.
- `writer-format.ts` handles text effects, paragraph styles, heading moves and conversion between text and tables.
- `writer-fields.ts` renders form controls, equations and table styles. Equation rendering loads KaTeX on demand.
- `writer-ruler.ts` aligns the horizontal scale with the visible paper and pins the vertical scale to the left of the window. Both use CSS pixels at 96 per inch and follow zoom. Page setup stores four margins in inches. DOCX converts them to twentieths of a point. The original margin value serves as the top edge and the fallback for older drafts.
- `writer-ink.ts` supports lasso selection and editable drawings inside the document. The page drawing layer uses the same stroke renderer. Ink on a page stays at page coordinates when text reflows. Drawing canvases move with the surrounding text. Both remain editable in local drafts and .cfwriter files. Word and HTML copies include page drawings as images after the text. Print and Save PDF use the visible layout.
- `writer-graphics.ts` renders editable charts and diagrams and applies image adjustments.
- `writer-package.ts` protects downloaded .cfwriter files with a password. Local drafts, templates and versions remain unencrypted.
- `writer-docx.ts` and `writer-import.ts` convert a subset of WordprocessingML. Drafts preserve the native editor JSON.

File → Home lists recent drafts. All drafts searches the saved titles in this browser. Info supports renaming and inspection. Version history opens named snapshots as copies. Save updates the local draft. Save as creates a separate draft, a protected download or a personal template. Export creates a Word file for the whole document, or HTML and text for the active tab. Print / PDF uses the browser print dialog. Closing the browser tab ends the session.

File → Settings opens the Options panel on demand. Its seven categories cover general preferences, display, proofing, saving, language, accessibility and advanced settings. Preferences are local to this browser and separate from document content. Page setup remains under Layout. Spell checking and voices depend on the browser. The interface is in English. Desktop integration and operating system file paths are outside the browser implementation.

### Validation and limits

Run `npx vitest run src/__tests__/writer*.test.ts`. Test the editor in the app by opening Word Editor, starting a document, reviewing a text change, inserting a page break and table, saving a version and reopening it. Inspect the frame network log to verify that the WordCraft assets are absent.

The feature inventory tracks the original editor. Full parity remains unverified. Word export combines tabs using headings and page breaks. Form values and equations become text, and diagrams become pictures. Print, HTML and plain text use the current tab. Local editing is the default. Review → Live editing starts an optional direct connection for two peers. Tracked changes cover inline text and individual splits or joins between top-level paragraphs. DOCX retains the visible paragraph breaks and omits their pending review markers. Complex Word files, nested lists, merged tables, floating objects, section breaks, fields and equation layout need more work. On-screen pagination keeps ordinary blocks together and allows a taller page for oversized blocks. Two-column and three-column previews use continuous flow. The browser controls print pagination.

## Historical design proposal

The following sections record the earlier integration proposal. The independent architecture above supersedes references to an embedded engine, Classic fallback and binary startup.

## 02 / Scope and evidence

The local WordCraft 0.21.0 source catalog and its generated parity checklist provide a starting point. The [feature inventory](writer-features.csv) lists 529 placements across 504 distinct command IDs. Of these, 517 placements have registered commands and 12 are catalog gaps. Some actions appear in multiple contexts. The catalog describes engine commands, and the installed browser build may differ. Inspect menus, dialogs, shortcuts and contextual states separately. Add any uncatalogued behavior to the inventory.

| Workspace | Preserve and exercise |
| --- | --- |
| File and quick access | New, open, templates, recent files, recovery, save, save as, properties, print, PDF, undo and redo |
| Home and editing | Full clipboard, font, paragraph, list, style, selection, search and replace groups, keyboard shortcuts |
| Insert and design | Images, shapes, symbols, links, page numbers, charts, themes, colors and effects |
| Layout and print | Paper size, margins, columns, sections, page breaks, headers and footers |
| References and mailings | Contents, notes, captions, citations, indexes, merge fields, labels and envelopes |
| Review and view | Comments, tracked edits, proofing, navigation, outline, read mode, zoom and window controls |
| Contextual tools | Table design and layout, picture and shape formatting, diagrams, equations, drawing and paths |
| Specialist tools | Developer controls, document checks, ribbon customization, language and accessibility options |

Retain specialist features even when used infrequently. Load their supporting code on demand only where the engine exposes a safe boundary. Built-in charts and mail merge may continue to use tabular data. They do not require a separate Sheets product.

**Release rule** — Preserve every verified workflow by default. Each exception needs a named feature, reason, user impact, alternative and explicit approval. No missing command can be hidden by a high overall score. Track browser-only restrictions and existing gaps separately. The 12 catalog gaps include dictation, online pictures, 3D models, screenshots, add-ins, online video, ink equation in two places, ink to math, translation, block authors and reading layout.

## 03 / Product experience

Match the Image Editor's Home composition and convertFlow's shared theme. Use IBM Plex Mono for the interface, the document's own fonts for content, and the existing dark and light tokens. Keep the top free of a duplicate logo. Keep the full Home ribbon as the default. Focus mode is reversible.

```text
+-------------------------------------------------------------------+
| convertFlow    Data    Image Editor    Word Editor    Notepad      |
+-------------+-----------------------------------------------------+
| Back        | WORD EDITOR                 +--------------------+  |
| Home        | Write documents right       | Document preview   |  |
| New         | in your browser             | Page and styles    |  |
| Open        | [New document] [Open...]    |                    |  |
| Info        | [Drop a document here]      +--------------------+  |
| Recover     | Templates    Blank   Letter   Resume   Report       |
| Save / As   | Recent documents                                    |
| Print       | Project brief.docx                  Local draft     |
| Export      | Meeting notes.docx                  Local draft     |
| Options     |                                                     |
+-------------+-----------------------------------------------------+
```

Show a drop target only when file handoff works. Recent entries must reflect recoverable content or authorized file handles. A filename alone cannot reopen a local file. On narrow screens stack the illustration below actions, collapse navigation into an accessible drawer and keep New and Open visible.

```text
+-------------------------------------------------------------------+
| Undo  Redo       Project brief.docx       Saved locally    Search |
| File  Home  Insert  Draw  Design  Layout  References  Review  ... |
| Clipboard | Font | Paragraph | Styles | Editing | Customize       |
+-----------+-------------------------------------------+-----------+
| Outline   |                 Ruler                     | Comments  |
| 1 Brief   |        +-------------------------+        | or        |
| 2 Budget  |        | Editable document page  |        | Format    |
| 3 Notes   |        | Table / image / text    |        | panel     |
|           |        +-------------------------+        |           |
+-----------+-------------------------------------------+-----------+
| Page 1 of 3   Words   Language   Proofing    View    Zoom         |
+-------------------------------------------------------------------+
```

The wireframe illustrates grouping. Existing tab order, icons, tooltips, shortcuts and customized groups remain authoritative. On selection, surface the relevant contextual tabs. Never replace the full ribbon with a shortened tool list. During loading show measured download progress and then a preparation state. A failed load retains the selected file in memory for retry.

## 04 / Architecture and boundaries

Today src/pages/app.astro hosts WordEditorTab.svelte. The shellState store selects the word tab. The tab mounts a same-origin iframe on first activation and keeps it alive. public/word-editor/index.html streams a gzip-packed WebAssembly payload of roughly 41 MB into the engine. Its theme and progress messages already cross the frame boundary. The File page currently lives inside that payload.

```text
Browser / app
  |
  +-- Astro shell + Svelte tab state
  |     |
  |     +-- Writer Home (small UI, templates, recent metadata)
  |     +-- Session controller (intent, progress, retry, focus)
  |                   |
  |          same-origin message bridge
  |                   |
  |     +-------------v--------------------------------+
  |     | Word iframe / Rust + WebAssembly             |
  |     | Ribbon -> command registry -> document model |
  |     |                 |                |           |
  |     |          undo / selection    layout -> paint |
  |     |                                  |           |
  |     |                    import / export / print   |
  |     +-----------------------+----------------------+
  |                             |
  +-- IndexedDB metadata + recovery snapshots
  +-- Cache Storage for versioned application assets only
  +-- Browser file picker / downloads / print dialog
```

**One owner for each state.** The shell owns navigation, theme, load state and pending intent. The engine owns document structure, formatting, selection, undo, layout, review and file conversion. The storage adapter owns recovery records. Avoid duplicating document content in Svelte stores or reconstructing a DOCX from rendered HTML.

| Option | Benefit | Cost and decision |
| --- | --- | --- |
| Keep engine and improve loading | Best continuity for complex files | First cold edit still pays engine startup. Recommended first release |
| Split the Rust engine | Smaller first editing payload if profiling identifies separable code | Requires source changes and stable module boundaries. Prototype after measuring |
| Separate lightweight writing engine | Potentially faster blank drafting | Two models, undo histories and conversion risks. Consider only as an explicit plain-draft mode |
| Full browser rewrite | Complete control of visual design | Reimplementation of layout, editing and formats. Defer while near-parity is required |

## 05 / Startup and document handoff

```text
Other tab -> Word selected -> Home visible
                                 |
                  New / Open / Template / Recover
                                 |
                     Queue one request ID
                                 |
              Cached assets? -- no --> Stream download
                    |                       |
                   yes                      |
                    +-----------+-----------+
                                v
                    Instantiate and initialize
                                |
                    Engine ready + capabilities
                                |
                    Dispatch intent once
                         |             |
                    Accepted        Failed -> Retry / Classic
                         |
                    First editable frame
```

Start with a capability spike. Confirm which commands the actual web host exposes and whether it can start without its own Home page. If handoff is missing, add a narrow Rust host adapter before replacing Home. Until then keep the existing entry path. Do not simulate canvas clicks, inject keystrokes or assume the engine registry is callable from JavaScript.

1. Start the picker directly from a user gesture. Cancellation leaves Home intact. Keep the original File until successful import. A later request supersedes a pending one only after confirmation if work could be lost.
2. Create one engine instance. Wait for explicit readiness, then send one versioned request. Match the origin, frame, session and request ID in both directions. Validate message fields and accept only allowlisted actions.
3. Return to the document only after the engine acknowledges the action and renders an editable selection. Returning to another tab must preserve the document, scroll position and undo stack.
4. On load failure offer retry and the current editor. If the acknowledgement was lost, query the request state before retrying a creation or import. Never silently reload an active document.

**Proposed bridge contract** — Only theme and progress are assumed today. Confirm other capabilities against the installed build.

| Direction | Message | Minimum data |
| --- | --- | --- |
| Engine to shell | ready | protocol version, session ID, build ID, supported operations |
| Shell to engine | new, open, recover | request ID, template ID or File or snapshot key |
| Engine to shell | accepted, editable, failed | request ID, document ID or actionable error |
| Engine to shell | dirty, persisted | document ID, revision and persistence target |
| Shell to engine | setTheme, focus | theme or focus target |

## 06 / Performance engineering

Measure Home and editing separately. The earlier subsecond target applies only to the lightweight Home under defined conditions. A 41 MB transfer at 20 Mbit/s takes about 16 seconds before overhead. Caching helps repeat launches. It cannot remove that cold transfer.

| Measure | Proposed gate |
| --- | --- |
| Unused Word tab | Zero Word engine requests |
| Home shell | At most 300 KB compressed incremental transfer excluding shared app assets |
| Home usable | Under 1 second at p75 after tab selection on reference desktop |
| Warm blank document | Target under 2 seconds from New to first accepted character, validate feasibility |
| Cold document | Report transfer, preparation, import and first-edit times separately |
| Resume retained tab | Under 150 ms at p75 with selection and history intact |
| Typing latency | Under 50 ms at p95 on a representative 20-page document |

Record device, browser, memory, network and exact build. Run at least ten cold and ten warm trials per reference configuration. Test a throttled connection and a lower-memory device. Capture resource timing, long tasks and peak memory. Verify typed text appears and is undoable. A removed loading element alone is insufficient.

Use one immutable manifest per engine release with content hashes for glue, binary, snippets and fonts. Stream decompression and compilation. Avoid double fetching. For unknown lengths show bytes or a preparation indicator. Install the manifest only after its assets validate. Retain the prior release for open sessions. Keep user files out of application caches. Test offline after one complete load and distinguish missing optional assets from unavailable editing.

## 07 / Persistence and fidelity

```text
File -> original bytes (immutable) -> engine import -> live document
                                           |               |
                                    compatibility report   +--> edits
                                                           |
                               +---------------------------+------+
                               v                                  v
                      Recovery snapshot                     Export copy
                               |                                  |
                       Atomic commit                      Reopen and check
                               |                                  |
                       Saved locally                      User file download
```

Prefer the current editor's native recovery format if it preserves all model state. Verify it before adding a second store. If no lossless snapshot exists, retain the engine's existing recovery and defer cross-session handoff. Never claim that a browser download overwrote the original.

| Proposed store | Key | Payload |
| --- | --- | --- |
| documents | documentId | title, source format, latest committed revision, timestamps |
| snapshots | documentId + revision | schema version, engine build, content blob, checksum |
| assets | content hash | embedded images and media with reference counts |
| preferences | profile | ribbon state, zoom, view and panel preferences |

Write a snapshot and update the latest pointer in one transaction. Preserve the previous valid revision until the new one commits. Debounce saves after edits and checkpoint during continuous typing. Track revisions so an older save cannot clear a later edit. Prevent concurrent writers using a revision check and offer a separate copy on conflict. On quota failure show an unsaved warning and immediate export. Browser storage can be evicted. Provide explicit backup, restore and deletion controls.

For complex DOCX files preserve the original, report unsupported content and save a new copy. Compare text, styles, images, section boundaries, numbering, comments, revisions and page geometry after reopening. Test PDF separately against print layout. Keep external resources blocked by default. Bound decompression and object sizes, reject malformed input gracefully, and avoid logging filenames or document contents.

## 08 / Delivery and verification

| Phase | Work | Exit condition |
| --- | --- | --- |
| A. Baseline | Pin the working build and source, record local patches, toolchain and asset hashes. Audit inventory | Reproducible build, browser evidence and working rollback |
| B. Startup | Instrument current iframe, caching, streaming, error recovery and lazy activation | Cold and warm numbers with no duplicate transfers |
| C. Home | Build responsive Home, verify host operations and document handoff | New, Open, templates, recovery and Back work without duplicate Home screens |
| D. Workflow | Add optional outline, focus and contextual refinements where gaps exist | Original ribbon and customizations pass regression tests |
| E. Optimization | Profile fonts, modules and conversion costs. Split only measured bottlenecks | Demonstrable improvement with intact fidelity |
| F. Release | Opt-in trial, compare against baseline and exercise rollback | Every required workflow passes or has an approved exception |

The earlier 2–4 week estimate covered a basic editor. It does not cover this scope. Budget the baseline and handoff investigation first. Estimate the remaining work after confirming build reproducibility, browser command access and measured cold-start cost. A full replacement is a multi-month effort with substantial uncertainty.

**Proposed repository layout**

```text
src/components/WordEditorTab.svelte    existing tab integration
src/components/writer/                 Home, recovery and status UI
src/lib/writer/                        bridge, session, metrics, storage
public/word-editor/                     active loader and versioned assets
public/sw.js                            offline asset lifecycle
tools/word-editor/                      pinned source recipe and patches
src/__tests__/writer/                   protocol and recovery tests
docs/writer-features.csv                feature-by-feature evidence
```

**Regression pack** — Use synthetic documents with known expected output. Include a blank letter, a styled report with a contents page, a long table with merged cells, tracked revisions with comments, footnotes and citations, mixed portrait and landscape sections, embedded images, an equation, multilingual text including Malayalam and RTL, and a damaged file. Exercise keyboard-only navigation, screen reader labels, input methods, light and dark modes, narrow screens, offline reload, interrupted saves, two tabs and quota exhaustion.

For each feature mark the baseline as verified, unavailable, partial or untested. Record the build, browser, fixture, steps, expected outcome and observed evidence. Then run the same check in the candidate. A command appearing in the ribbon is insufficient. For example, apply a numbered list, indent the second item, undo, redo, export and reopen. Verify numbering and indentation survived.

**Rollback** — Keep the current editor available behind a release switch. Change the default only for new sessions. On regression, route new sessions back to the pinned build, preserve existing snapshots and let open documents save before switching. Never downgrade a snapshot in place.
