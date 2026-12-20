# ConvertFlow settings review

16 December 2026 · Local web build · [Application](http://localhost:4321/app/)

## Decision

Keep the current visual style and the shared settings registry. Prioritise three promises a user should be able to trust before expanding the settings menu.

1. A backup never contains credentials.
2. A failed restore leaves the existing workspace intact.
3. Users can see exactly what will be exported, reset or erased, on a phone as well as a desktop.

**Immediate guidance.** Treat existing workspace exports as sensitive if provider credentials were configured. A masked field still exported its value in the test. No real credentials or user documents were used. This audit found no evidence of a real credential disclosure to another party.

## Evidence and priorities

| Priority | Finding | Evidence | Recommended change and release check |
|---|---|---|---|
| P0 | Workspace JSON includes provider credentials | In an isolated Chrome profile, typing a dummy key saved it immediately to appSettings. The real export button generated a Blob containing the same marker. The export excludes the separate Hugging Face token. Both OpenAI and Anthropic fields live inside the copied settings object. | Keep credentials out of ordinary preferences. Offer session use by default and explicit device retention. Allowlist portable fields on both export and import. Verify all three provider markers are absent and old backups cannot replace existing credentials. |
| P0 | Restore can discard good data before replacement succeeds | With an in-memory storage fixture, an envelope with an empty object or array passed validation and removed an existing editor record. A forced write failure returned one restored and one skipped. The previous record was gone. The UI ignores the result and reloads. | Validate the version, nested schemas and usable records. Display a count and conflict preview. Stage a new version, verify writes and switch only after success. Retain a recoverable previous version. Test empty, malformed, oversized and interrupted imports. |
| P1 | Backup coverage is overstated | A seeded Sheet Editor entry was absent from the exported JSON. Writer documents use IndexedDB. Data Editor filters files larger than its persistence threshold before writing. | Rename the current feature “Back up Data workspace and preferences” until coverage expands. Show included, excluded and unsaved items before download. Offer separate editor exports where full restoration cannot be guaranteed. |
| P1 | Clear all has a different scope from its warning | In a disposable browser, Clear all removed a test dataprep localStorage record. Sheet data, Writer preferences and a sessionStorage marker survived reload. The implementation does not address IndexedDB. | Separate reset preferences, forget credentials, clear recent history and delete saved work. Preview counts, offer backup, require explicit selection and report skipped stores. Preserve unrelated same-origin records. |
| P1 | Settings is clipped on phones | At 320 and 360 CSS pixels, the dialog interior measured 318 and 358 pixels. The grid measured 951 pixels wide. At 360 the theme group and privacy checkbox ended at x=932. | Use a zero-minimum grid column and shrinkable children. Keep only the section navigation internally scrollable. Stack provider fields and row controls. Verify every control at 320, 360 and 390 pixels, large text and RTL. |
| P1 | Destructive confirmation lacks keyboard containment | Opening Clear all left focus on search outside the confirmation. Escape left the dialog open. | Focus Cancel initially. Keep keyboard focus within confirmation, make the background inert, support Escape and restore focus to the trigger. Check both import and deletion with keyboard only. Keep the main floating settings panel non-modal. |
| P1 | Both zero-second auto-lock settings fail | Entering zero stored 30 and 60 seconds. The number handler treats zero as a missing value. Both timer implementations use zero for disabled. | Provide an explicit Off option. Preserve zero and distinguish it from blank or invalid text. Verify after reopening and while editing a dataset. These locks guard editing, not access to data. |
| P2 | Text sizing misses key controls | Changing Default to Large changed the root from 14 to 16 px. The sampled setting label stayed 12 px, heading 10 px and settings button 13 px. | Use relative typography for controls and headings. Keep editor content size separate. Test zoom, contrast and motion in each embedded app. |
| P2 | Search hides real features | With Advanced off, “Ollama” and “auto-lock” returned nothing. “sheet” and “notepad” returned nothing. “word editor” matched the Data Editor section through word wrap. | Index app names, aliases and option values. Show disabled matches with an Enable Advanced link. Identify each result's scope. Provide direct routes into app-owned settings. |
| P2 | Filtered section reset is broader than the visible results | Search filters the rows. Reset section still uses every resettable definition, including hidden advanced options. Secrets are excluded. | Show a preview with the count and names of all changes. Offer Reset visible results and Undo. Verify hidden values survive a visible-only reset. |
| P2 | Failed preference writes look successful | The store applies changes in memory and silently ignores storage errors. Window placement also reads localStorage without an error guard. | Show “Applied for this session only” if saving fails. Reopen and reload with blocked storage and quota exhaustion. |
| P2 | Provider configuration can silently disappear | An out-of-range provider chunk size deletes the saved override. The number input declares a step of 64 but the handler accepts other rounded values. | Keep the last valid value, show validation inline, and make “Use default” explicit. Show the effective provider, model and chunk size. |
| P2 | Settings are only partly translated | Window search, reset buttons, confirmation feedback and some navigation labels are literal English in the component. | Move these strings into the existing locale files. Search both translated labels and common English terms. Check long translations and RTL. |

### Source references

- [Settings store](../src/stores/appSettings.ts#L132) handles loading, persistence and clearing. [Workspace code](../src/lib/workspace.ts#L11) defines exclusions, parsing and replacement. [Restore UI](../src/components/SettingsWindow.svelte#L218) decides when to reload.
- [Data Editor persistence](../src/stores/editorState.ts#L56), [Writer database](../src/lib/writer.ts#L285), [Writer preferences](../src/lib/writer-preferences.ts#L34) and [Sheet Editor storage](../src/components/toolkit/custom/SpreadsheetView.svelte#L9) use different persistence paths.
- [Window filtering and positioning](../src/components/SettingsWindow.svelte#L48), [section reset](../src/components/SettingsWindow.svelte#L164), [numeric input](../src/components/SettingsWindow.svelte#L372), [confirmation overlay](../src/components/SettingsWindow.svelte#L477) and [mobile grid](../src/components/SettingsWindow.svelte#L618) explain the UI findings.
- [Settings definitions](../src/lib/settings-registry.ts#L47), [preset timer](../src/components/ConvertToolbar.svelte#L106), [prep timer](../src/components/PrepLockButton.svelte#L19) and [accessibility styles](../src/styles/globals.css#L125) show the intended behaviour.

## Proposed navigation

The current web window has twelve sections. Three of the first four are Appearance, Syntax and Editor. The last two refer primarily to Data Editor. Make scope visible and keep advanced controls close to the task they affect.

| Group | Contents |
|---|---|
| General | Theme, interface language, startup workspace, reopen last app and support panel visibility |
| Accessibility | Interface size with live preview, contrast, reduced motion and keyboard shortcut reference |
| Apps | Data, Word Editor, Sheet Editor, Image Editor, Notepad and Tools. Link to existing app settings when available. Show a short summary of each app's save and recovery behaviour. |
| Connections | Provider credentials, Hugging Face, local model endpoint and connection status. Keep interface language separate from content translation. |
| Storage & recovery | Per-app storage, unsaved items, recent files, backup, restore preview and selective deletion |
| Privacy | Analytics, remembered credentials, temporary file transfers and a plain-language list of features that contact external services |
| Help & about | Build version, update status, documentation, support and diagnostics with private content excluded |

Keep search, per-setting reset, the desktop window controls and immediate visual previews. Add a “Changed settings” filter. Show “Applies to” and “Takes effect” where a setting affects only new files, the next provider change or one app. On the homepage, offer a short route to appearance, language and accessibility. Load full settings only on demand.

## Checks still needed

- **Desktop.** I found settings for minimise to tray and automatic update checks without matching consumers in the reviewed runtime. Confirm on an installed build before removing or promising them. The manual checker treats any unequal version string as an available update. Compare versions in order and source the build number from one place. [Runtime](../src/lib/tauri-runtime.ts) and [update check](../src/components/SettingsWindow.svelte#L239).
- **Analytics.** The [event helper](../src/lib/analytics.ts) checks the opt-out flag. Confirm hosted page-view behaviour and any injected scripts separately against the [privacy page](../src/pages/privacy.astro). No production traffic was assessed.
- **Embedded editors.** The Word, Image and Notepad wrappers forward theme changes. Verify locale, text size, high contrast and reduced motion inside each editor before describing those settings as site-wide.
- **Cross-tab state.** Preferences are written as one object. Test two open tabs changing different preferences, restoring a backup and clearing saved data. Reconcile changes before a stale tab writes again.

## Verification scope

Chrome used disposable profiles on the local app at desktop width and emulated phone widths. The export check inspected the generated download in memory. The clear check only used synthetic data in a separate profile. Restore failure cases ran against the actual workspace module with a simulated storage backend. All 21 existing tests in the settings registry, workspace and Writer settings suites passed. They do not cover the observed browser failures. Safari, Firefox, physical phones, deployed analytics and the desktop runtime remain unverified.
