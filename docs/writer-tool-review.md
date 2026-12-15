# Writer tool review

The [WordCraft catalog at cf936bb](https://github.com/storytold/wordcraft/blob/cf936bb832a678c732508e16955436720622a231/crates/engine/src/catalog.rs) matches the first four columns of the [inventory](writer-features.csv) in all 529 rows, covering 504 distinct command identifiers. The [published registration checklist](https://github.com/storytold/wordcraft/blob/cf936bb832a678c732508e16955436720622a231/docs/parity-checklist.md) describes WordCraft itself. The last CSV column records evidence for our independent editor. Empty cells need verification.

## Workflow checks

| Area | Verified behavior | Limit |
| --- | --- | --- |
| Layout and printing | Page borders, manual page breaks, first and even page headers and footers, custom starting numbers, up to three columns | Multi-column preview flows continuously. Page sizes and margins apply to the whole draft. Browser support determines printed margin boxes. |
| Word files | Writer DOCX round trips include floating pictures aligned to either side, page settings and native footnotes and endnotes. | Third-party documents use a simplified import path. Complex sections, overlapping shapes, embedded objects, equation layout and nested lists can change. Compare with the original before distribution. |
| Draw | Optional freehand conversion for lines, ellipses and rectangles with a pen or pencil | No handwriting-to-equation recognition. Page ink exports as raster pictures after the text in Word and HTML. |
| References | Refreshable contents and bibliographies, source editing, numbered and author-year citations, figures, index and legal citation lists | Generated lists export as paragraphs. Numbered entries, citations and notes use separate mechanisms. The editor shows note text on hover or through Show notes. Browser print includes note text inline. |
| Personalization | Formatting macro recorder, nine keyboard bindings and toggles for ribbon buttons | Settings are browser-local. The recorder supports selected formatting actions. There is no VBA execution. |
| [Google Docs editing shortcuts](https://support.google.com/docs/answer/179738?hl=en) | Keyboard help, formatting transfer, selection counts, whole-word search | The browser and operating system may intercept some shortcuts. |
| [Zoho Writer](https://www.zoho.com/writer/features.html) | Focus, local templates and versions, locked passages, field controls, local data merge and two-editor collaboration | Cloud workflows, account permissions and hosted collaboration remain open. AI functionality was excluded by request. |

## Live editing

1. Open Review → Live editing in both browsers. In the source document, select Invite an editor. Send the invitation privately to one trusted collaborator.
2. The collaborator pastes it into the invitation field and selects Join as a new copy. They return the reply code privately.
3. The host pastes the reply and selects Connect. Both editors see a Live control. Edit the active tab together. Select Live to disconnect.

Only use this with a trusted person. The invitation and reply include connection information. A direct WebRTC path must be available. No relay service is configured. The browser test used two separate editor instances on one machine. Connectivity across machines and networks remains unverified.

The active tab includes pictures, ink, annotations and tracked edits. Each participant can retain a copy. The title, layout, source library, other tabs, local preferences and version history remain local. Save a copy before and after working together. Changing tabs or documents disconnects the pair. Simultaneous edits to a single drawing or other atomic object may overwrite one another. Text locks reduce accidental changes. They are removable from a local copy.

## Searchable commands

Chrome captured 310 entries through Search commands and help. A result can open a dialog, select a preset or run an action. Some tools share a dialog, and contextual commands need a suitable selection. This list measures discoverability only.

### Home

Font effects / Caps · Small caps · Font effects / Caps · All caps · Font effects / Decoration · Double underline · Font effects / Decoration · Double strikethrough · Font effects / Decoration · Dotted underline · Font effects / Decoration · Wavy underline · Font effects / Line color · Font effects / Effect · Shadow · Font effects / Effect · Outline · Font effects / Effect · Emboss · Font effects / Effect · Engrave · Font effects / Letter spacing (pt) · Font effects / Raise text (pt) · Font effects / Border · Font effects / Emphasis · Font effects / Shading · Font effects / Shading color · Font effects / Hide in print · Paragraph settings / Direction · Left to right · Paragraph settings / Direction · Right to left · Paragraph settings / Space before (pt) · Paragraph settings / Space after (pt) · Paragraph settings / First line indent (pt) · Paragraph settings / Keep with next · Paragraph settings / Keep lines together · Paragraph settings / Widow and orphan control · Paragraph settings / Page break before · Paragraph settings / Paragraph border · Paragraph settings / Shading · Paragraph settings / Shading color · Paste · Paste special · Clipboard pane · Keep source formatting · Merge formatting · Keep text only · Copy formatting · Paste formatting · Cut · Copy · Format · Format painter · Font · Font size (pt) · Increase font size · Decrease font size · Change case · Clear formatting · Bold · Italic · Underline · Strikethrough · Subscript · Superscript · Highlight · Font color · Font effects · Bullet list · Numbered list · Decrease indent · Increase indent · Show paragraph marks · Align left · Align center · Align right · Align justify · Line spacing · Paragraph settings · Normal · Heading 1 · Heading 2 · Paragraph style · Heading 3 · Heading 4 · Heading 5 · Heading 6 · Find · Replace · Go to page · Advanced find · Find next · Find previous · Select all · Dictate · Editor

### File

Home · New · Open · Info · Version history · Save · Save as · Export · Print / PDF · Settings · Options · Share · All drafts · Rename · Protected copy · Personal templates · Inspect document · Check accessibility · Export / Protected Writer copy (.cfwriter) · Export / Word document (.docx) · Export / Current tab (.html) · Export / Current tab (.txt) · Export / Print current tab / Save PDF

### Tools

AutoCorrect options

### Quick access

Undo · Redo · AutoSave

### Insert

New tab · Page break · Blank page · Table · Text to table · Pictures · Shapes · Chart · Diagram · Link · Comment · Header · Footer · Page options · Page number · Format page numbers · Different first page · Different odd and even pages · Remove header · Remove footer · Date · Time · Horizontal rule · Symbol · Equation

### Draw

Select · Lasso select · Pen · Pencil · Eraser · Arrow · Highlighter · Line · Rectangle · Ellipse · Ink to shape · Clear ink · Ink replay · Drawing canvas · Edit drawing

### Design

Modern · Classic · Book · Typewriter · Font effects · Paragraph settings · Page borders · White · Ivory · Mist · Quote · Code block

### Layout

Margins · Orientation · Size · Columns · Breaks · Indent left · Indent right

### References

Table of contents · Update table · Remove contents · Outline · Footnote · Next footnote · Show notes · Endnote · Citation · Sources · Citation style · Bibliography · Caption · Table of figures · Mark entry · Insert index · Mark citation · Table of authorities · Update fields · Update table of figures · Update index · Update authorities · Update bibliography

### Mailings

Recipients · Insert field · Sort & filter · Check for errors · Preview · Find recipient · Go to record · Finish merge

### Review

Live editing · Word count · Spelling · Language · Lock text · Unlock text · Check accessibility · Alt text · Add comment · Comments · Previous comment · Next comment · Delete comments · Delete resolved comments · Delete all comments in tab · Read aloud · Stop · Track changes · Previous change · Next change · Accept · Reject · Accept all · Reject all · Versions

### Outlining

Level 1 · Level 2 · Level 3 · Body text · Promote · Demote · Move up · Move down · Headings · Ascending · Descending

### Developer

Text · Checkbox · Date · Number · Email · Dropdown · Combo box · Fields · Properties · Clear values · Check form

### View

Document tabs · Pageless · Text width · Focus · Line focus · Navigation pane · Ruler · Vertical ruler · Gridlines · Zoom in · Zoom out · 100% · Go to page · One page · Page width · Keyboard shortcuts · Customize ribbon · Customize keyboard · Record macro · Macros

### Table Layout

Above · Below · Before · After · Merge cells · Split cell · Header row · Header column · Delete row · Delete column · Delete table · Table to text · Select table · Select row · Select column · Select cell · Top · Middle · Bottom

### Table Design

Plain · Banded rows · Accent · Ledger · All borders · Horizontal · No borders · Shading

### Picture Format

Crop & rotate · Corrections · Reset picture · Edit graphic · In line · Float left · Float right · Alt text · 160 px · 320 px · 480 px · 640 px · Reset size · Remove picture

