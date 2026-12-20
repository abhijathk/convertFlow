# ConvertFlow Tools review
16 December 2026 · local development snapshot · 315 tools across 20 populated categories

## Decision

Fix sensitive input retention first. Make existing features easier to find, then build **Compare spreadsheets** as the first new workflow. A person checking two monthly reports can already import tables, join rows and compare text. They still have to work out which records changed and export the evidence themselves.

The [inventory](toolkit-inventory.csv) lists each tool, category, declared modes, input, options and implementation group. Priorities below reflect observable gaps, breadth of reuse and implementation complexity. There are no usage analytics or customer interviews behind this ranking.

## Findings that change priorities

### 1. Sensitive input survives in local storage

In an isolated Chrome profile I entered a dummy string in Password Strength Checker, TOTP / 2FA Codes and Encrypt / Decrypt Text. All three wrote the string to their corresponding localStorage entries. This checks device persistence only. I found no evidence in this test of transmission to a server.

The shared [ToolView](../src/components/toolkit/ToolView.svelte) loads previous inputs and writes both input boxes and the options object on change. Its text clear action keeps options. The [homepage](../src/pages/index.astro) can also write imported text into the destination tool's saved state. Fix both paths. Separately review custom views, which have their own state handling.

- Make sensitive tools memory-only. Never persist passwords, keys, token seeds or message contents. Use an explicit allowlist for harmless options such as units and format.
- Stop reading existing sensitive entries. Deploy targeted cleanup for those keys without discarding unrelated drafts or preferences. Provide a clear saved data action and update the [privacy page](../src/pages/privacy.astro).
- Use disposable test strings to verify that typing, paste, file handoff, mode changes, clear and reload leave no sensitive value in browser storage. Do not collect input values in analytics.
- Replace the unconditional local processing message with per-tool guidance. For example, [HTTP Client](../src/components/toolkit/custom/HttpClientView.svelte) sends a user-requested network request. Explain the destination before sending. Distinguish a model download from uploading user content.

### 2. The gap between available and discoverable tools is measurable

The Tools index uses literal substrings across name, description and keywords. The homepage ranks its own results. Neither index directly includes the complete set of workspace commands. Of 315 entries, 150 declare multiple modes, totalling 786 choices. The largest has 24. These are choices within tools and should not inflate the tool count.

| Query tested in Tools metadata | Result | Suggested destination |
|---|---|---|
| generate qr code | 0 matches | QR Code Generator |
| excel to csv | 3 matches including two PDF entries | Sheet Editor with CSV export |
| csv to excel | Same 3 matches | Sheet Editor with XLSX export |
| jsonl to csv | 0 matches | Data conversion workflow with a nested-field mapping preview |
| csv diff | 0 matches | New keyed comparison workflow |
| pivot | Pendulum Lab only | Pivot table in Sheet Editor, retain physics for pendulum searches |
| transcribe | Speech to Text and a genetics tool | Rank audio transcription first for audio queries |
| remove background | Background Remover and AI Image Tools | Open the focused remover first, keep the suite as an alternative |

Add a shared index of actions with destination, mode, aliases, accepted extensions and outputs. Rank exact phrases and directional format pairs ahead of description matches. Keep the current lazy loaders. Test that the first result opens the requested mode, including on mobile. See [Tools search](../src/lib/toolkit/meta.ts), [home search](../src/lib/home/open.ts) and [mode generation](../src/lib/toolkit/combine.ts).

### 3. File suggestions and tool handoffs need work

The [homepage router](../src/pages/index.astro) suggests CSV Studio for XLSX, XLS and Parquet, while [CSV Studio](../src/lib/toolkit/defs/data.ts) takes delimited text. The spreadsheet branch skips Sheet Editor. The Office branch groups DOCX, PPTX and DOC and skips Word Editor. The existing text handoff covers selected textual inputs up to 4 MiB. Other paths ask the user to choose the file again.

| Input | First offer | Next action |
|---|---|---|
| XLSX, XLS, ODS | Sheet Editor | Choose sheet, then export CSV or XLSX |
| DOCX | Word Editor | Edit or export PDF |
| CSV, TSV | Preview table | Clean, compare or open Sheet Editor |
| Parquet | SQL Playground where supported | Preview schema and choose columns |
| Scanned PDF | OCR | Review recognised text before export |
| PNG or JPEG | Image Editor | Resize, remove metadata or convert |

Keep unsupported formats explicit. For binary handoffs, prototype a same-origin, single-use transfer with expiry and a size cap. Prefer in-memory transfer where possible. Avoid durable raw files by default. Extend the current Copy, Download and ZIP actions with a compatible **Open in** menu. A first end-to-end test should import CSV once, clean it, open it in Sheet Editor and export it without selecting the source twice.

### 4. Reliability and UI consistency

I ran 15 targeted suites with 508 checks. Initially 506 passed. Retrying the two failures with network access cleared the currency example. One failure remained in [toolkit-text.test.ts](../src/__tests__/toolkit-text.test.ts). Four colour controls use the wrong option type according to the test: badge colour, manifest theme, manifest background and histogram colour. Inspect the expected value syntax before changing them, especially named colours and hex prefixes. Fixture the exchange-rate response for routine offline tests and separately check the live service.

The common view already provides progress and ZIP downloads. Improve long jobs with cancellation, a per-file outcome list, retry failed items and protection against duplicate output names. Review async state when changing mode or tool mid-run. The runner checks a ticket when a job finishes, but state changes that do not start another job can leave a prior ticket valid. Reproduce with a delayed file conversion before classifying this as a defect.

## New capabilities to prioritise

| Order | Proposal and placement | First useful release | Acceptance check | Effort |
|---|---|---|---|---|
| 1 | Compare spreadsheets in Data and Sheet Editor | Match CSV or workbook rows by one or more keys. Show added, removed, modified and ambiguous rows. Export a change report. | Reordering rows produces zero edits. Duplicate keys never silently overwrite rows. Preserve leading zeros. | Medium |
| 2 | Pivot table in Sheet Editor | Group by rows and columns, sum, count, average, filter and export to a new sheet. | Totals reconcile with the selected source, including blanks and filtered rows. | Medium |
| 3 | Fill PDF forms in PDF Studio | Discover existing interactive fields, fill text and checkboxes, save editable or flattened output. | A reopened file preserves values. Flag unsupported form types before editing. | Medium to large |
| 4 | Reusable data checks in CSV Analyzer | Required fields, type, allowed values, uniqueness and range rules with row-level error export. | Save rules without source data, rerun on a second file and identify the failing cells. | Medium |
| 5 | Batch merge and split tables in Data | Stack files by column name, flag conflicting types, split by value or row limit and download a ZIP. | Reordered columns align correctly. Input and output row totals match. | Medium |
| 6 | Captions in Media | Send speech transcription to Subtitle Tools and preview timed captions in Video Editor. | A user can correct timing, export SRT or VTT and reopen it with the same timestamps. | Medium |
| 7 | Contact and calendar files in Utilities | Convert CSV rows to VCF contacts or ICS events with field mapping and preview. Reuse QR field definitions. | Test Unicode names, escaping, time zones and duplicate entries. | Small to medium |
| 8 | PDF accessibility inspection in PDF Inspector | Report missing document language, title, tags and image descriptions where detectable. | Separate detected issues from manual checks. Avoid claiming full compliance. | Medium to large |

Effort is relative, with no staffing or delivery dates assumed. These are gaps in the reviewed catalog and workflows. Some underlying operations already exist in general-purpose tools.

## Recommendations by category

| Category | Tools | Most useful improvement |
|---|---:|---|
| Developer | 53 | Group frequent tasks by format and intent. Open JSON formatting, schema and diff with the current input. Offer a direct route to each encoder mode. |
| Utilities | 37 | Group everyday, date, science and calculator modes. Put a category label on ambiguous hits. |
| Text | 29 | Link cleanup, line operations and comparison. Show a reversible before/after preview for destructive transforms. |
| Design | 24 | Pass palettes into contrast and colour-vision checks. Export CSS variables with descriptive names. |
| PDF | 20 | Use one file session for organise, edit and export. Distinguish text overlays, form filling, flattening and redaction. |
| Images | 18 | Reuse converter presets across batches. Show before/after dimensions, file sizes and metadata retention. |
| Data | 15 | Add keyed comparison and repeatable schema checks. Link joins, profiler and Sheet Editor. |
| Media | 15 | Connect transcription, subtitles and video. Surface estimated model download size, cancellation and retry. |
| Chemistry | 13 | Link calculations to notebook entries with units, assumptions and references. Keep outputs reviewable. |
| Unit Converters | 12 | Remember favourite unit pairs separately from input values. Put precision and rounding next to the result. |
| LLM Dataset Prep | 12 | Combine existing validation, deduplication, redaction and splitting into a reviewable sequence with a change count per step. |
| Business & Finance | 11 | Show rate source, effective date and assumptions on exported comparisons. Clearly identify unavailable live inputs. |
| Files | 11 | Join inspection, duplicate detection, rename preview and archive export. Flag collisions before download. |
| AI & LLM | 11 | Carry model selection between token, cost and context estimates. Make pricing dates and approximations visible. |
| Security | 8 | Remove sensitive persistence, offer explicit clear controls and distinguish generated secrets from examples. |
| Hardware & Electronics | 7 | Expose submodes in search and keep units visible beside values. |
| Physics Lab | 7 | Link directly to individual simulations and add reproducible parameter snapshots for comparison. |
| Social | 4 | Connect caption checks, thread splitting and platform previews in a single flow. |
| 3D & Making | 4 | Carry model dimensions and units from preview to cost estimation with explicit assumptions. |
| Print & Classroom | 4 | Add shared paper profiles, margins and print preview across generators. |

## What to defer

Keep the existing focused entry points for PDF Studio, PDF Organiser, background removal, CSV and text tools. They solve overlapping tasks with different levels of control. Link them with shared inputs before considering consolidation. Avoid adding a second spreadsheet app, another general converter or separate cards for every mode. Revisit consolidation only after observing task completion and redundant switching.

## Verification and limits

- The [inventory](toolkit-inventory.csv) was built from the current generated index and runtime definitions. All 315 unique IDs loaded through the [group loader](../src/lib/toolkit/loader.ts). Names, descriptions and categories matched, each had an About entry and all declared custom view keys resolved to registrations.
- 70 entries use custom interfaces and 55 declare file input. The remaining 190 use the shared text, dual input or options path. This classification is by top-level definition. Individual modes may change input type.
- Chrome checks covered the All tools banner and 20 populated category banners in both themes at 320 and 1440 pixels, plus targeted storage checks. The catalog declares a Math & Statistics Lab category with no direct entries at this snapshot. Several maths tools appear in Data and Utilities.
- The automated example tests do not establish file fidelity, all custom interface behaviours, offline model availability, numerical correctness across every mode or browser compatibility. Before expanding, add representative file fixtures and manual checks on Safari, Firefox and a touch device.
- Suggested release criteria are zero sensitive test strings persisted, the expected destination first for each supported search fixture, no repeated file selection in the first handoff flow and a green offline test run. No product code was changed as part of this audit.
