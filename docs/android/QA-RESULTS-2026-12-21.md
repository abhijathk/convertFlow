# QA results, 21 Dec 2026 (cloud build, branch feat/businessflow-kit)

| Check | unitsFlow | businessFlow |
|---|---|---|
| Unit tests (`npm test`) | 2,531 of 2,531 pass (whole suite) | same run |
| Web bundle (`build-flavor.mjs`) | builds, 9.9 MB | builds, 12.5 MB (the invoice generator's PDF engine adds 2.4 MB) |
| Shell sweep (`FLAVOR=<flavor> npm run test:flavor`) | 12 tools, 94 screens, 0 problems (also on main) | 12 tools, 69 screens, 0 problems; the currency converter shows its no-connection message (the test has no network) |
| Android build | not run: Google's Android download host is blocked here | not run |
| Phone test (`qa-android.py`) | yours, on a phone or emulator | yours; qa-android.py's passes are written for converters |
| Store screenshots | yours (`store-screenshots.py units`) | yours (`store-screenshots.py business`, flow added) |

**businessFlow scope:** convertFlow's whole Business & Finance section (category `business`), all 12 tools,
including the currency converter (live rates, so businessFlow keeps the internet permission), the invoice and
document generator (its own screen; PDFs save through Android's share sheet) and the podcast feed, RSS reader and
invoice tool. unitsFlow stays offline: none of its tools needs the internet.

**Android code to compile and test on your Mac:** `shareFile` in `scripts/apply-android-native.mjs` (new
Kotlin), the kept INTERNET permission for businessFlow, and the CSP in `tauri.business.conf.json` that lets the
app reach api.frankfurter.dev. Not checked here: a live rates download and saving a file on a phone.

**Found and fixed:** six businessFlow calculators (average return, IRR and NPV, payback period, debt payoff plan,
debt consolidation, budget) read a list from a text box that the app shell did not show, so they opened with an
error. Calculator screens now show the tool's text box with its example filled in.

**Not covered by the sweep:** layout and touch on a real screen (jsdom has no layout), the Android share sheet,
haptics and safe-area insets. Those need the phone run.

**Build notes**
- `npm ci` fails here because `xlsx` comes from cdn.sheetjs.com, which this cloud computer cannot reach. For these
  runs only, xlsx 0.18.5 from the npm registry stood in; package.json and the lockfile are unchanged.
- The sweep runs MobileShell in jsdom with Svelte's browser build (`vitest.e2e.config.ts`); `PUBLIC_APP_CATEGORY`
  picks the section the same way `build-flavor.mjs` does.

## chemistryFlow, 22 Dec 2026 (branch feat/chemistryflow-kit)

| Check | Result |
|---|---|
| Unit tests | 2,531 of 2,531 pass |
| Web bundle | builds, 15.1 MB (unitsFlow 9.9 MB and businessFlow 12.5 MB unchanged) |
| Shell sweep (`FLAVOR=chemistry npm run test:flavor`) | 15 tools, 71 screens (64 calculators and 7 interactive tools), 0 problems |
| Android build, phone test, screenshots | yours, as for the other apps |

**Scope:** all 15 tools of the Chemistry section. None is left out: every tool runs in the phone's WebView with
no internet. The seven interactive tools (periodic table, formula directory, molecule studio, mechanism animator,
plot studio, lab timer, lab notebook) open in their own screens, and their exports (CSV, PNG, PDF, SVG, MOL, notes)
save through the share sheet.

**Check on a phone:** file import in Plot studio and Lab notebook, the periodic table's Print button (Android's
WebView may not print; PDF works), lab timer alerts (the WebView has no notifications, so the timer beeps only while
the app is open), and the PubChem and RSC links.

## Phone readability check, 22 Dec 2026 (branch feat/chemistryflow-kit)

The shell sweep now also checks every screen the way a phone shows it (`e2e/phone-check.ts`), at 360 px wide:
no text under 12 px (SVG text measured as drawn), nothing wider than the screen unless the view zooms to fit, and
buttons, links and fields at least 40 px tall. A screen that only opens no longer counts as a pass.

| App | Before | After |
|---|---|---|
| chemistryFlow | 44 problems: periodic table (900 px wide, 7 to 11 px text), plot and mechanism drawings (5.5 to 9 px labels), 21 small controls | 0 |
| unitsFlow | converter column heading at 11 px; one false alarm in the check, fixed | 0 |
| businessFlow | invoice table headings at 11 px | 0; the invoice item table still scrolls sideways (a note, not a failure) |

**chemistryFlow changes**
- Periodic table: on a phone, symbol-only tiles (44 px), period numbers stay on the left while the table scrolls,
  pinch to zoom or − / Whole table / + buttons, and the selected element shows above the table with a Details button
  instead of jumping down the page. Search scrolls the table to the element it finds.
- Molecule studio and formula directory: pinch to zoom on the 3D viewers, plus − and + buttons in molecule studio.
- Plot studio: the chart is drawn at phone size, so axis labels are 12 px or more.
- Mechanism animator: larger atom labels in the structures; 44 px step buttons.
- Every interactive tool: 44 px buttons and fields, 15 px field text, 44 px checkbox rows (`src/components/flavor/phone-views.css`, app only; the website keeps its layout).

**Still needs a real phone:** how pinch zoom feels on the periodic table and 3D viewers, drawing in molecule studio's
structure editor with a finger, and the earlier items (file import, Print, timer alerts, links). Before each release,
`node scripts/phone-check.mjs <app>` runs the same check in real Chromium on your Mac.

| Run | Result |
|---|---|
| Unit tests | 2,531 of 2,531 pass |
| Sweeps with phone check | units 94 screens, business 69, chemistry 71: 0 problems each |
| Bundles | unitsFlow 10.0 MiB, businessFlow 12.6 MiB, chemistryFlow 15.2 MiB |

## Full web detail on the phone, 22 Dec 2026 (branch feat/chemistryflow-kit)

Calculator screens in the section apps showed only the first table's first two columns, with the headline as a
small line under it. The web app's results panel shows much more. Every calculator screen now uses
`src/components/flavor/PhoneCalc.svelte`, which shows all of it, laid out for a phone:

- the headline in its own card;
- every table with its title and column names; three-column tables as tables, wider ones as one block per row
  with each value under its column name;
- the breakdown donut with each part's share, the line chart (drawn at phone size, tap to read the values at a
  point) and the schedule with its tabs (scrolls sideways and down, first column fixed);
- notes, the tool's About text (intro at the top, the rest at the bottom), and Copy results and Save or share as
  text, as on the web.

Converter screens in unitsFlow now show the converter's About text too. Options were already complete: every
option the web shows for a mode is on the phone form (checked for all 226 modes).

| App | Screens that gained detail |
|---|---|
| businessFlow | 29 donut charts, 27 line charts, 12 schedules, 51 About sections, the mortgage summary's second table and third column |
| unitsFlow | 89 converter About sections; the 5 size charts gained their About text |
| chemistryFlow | 11 screens with more than one table, 22 screens with tables of three to fifteen columns, 4 donuts, 5 charts, 1 schedule, 61 About sections; the periodic table's selected-element card also shows electronegativity, ionisation energy and melting and boiling points, as the web inset does |

The sweep now counts these on every screen, and the counts match what the calculators produce. Unit tests: 2,531 of
2,531 pass. Phone check: 0 problems in all three apps (its width rule now takes off the screen's side padding).
Bundles: unitsFlow 10.1 MiB, businessFlow 12.6 MiB, chemistryFlow 15.2 MiB.

## Short lines, loader, settings and icons, 22 Dec 2026 (branch feat/chemistryflow-kit)

- **Short lines:** every businessFlow and chemistryFlow tool and calculator now has a few-word line under its name,
  as unitsFlow's converters do (`src/lib/flavor-briefs.ts`, 27 tools and 136 calculators, unitsFlow's 5 size charts
  included). They replace the first sentence of the About text that used to show in calculator lists. The full About
  text still shows on each calculator's screen.
- **Icons:** molecule studio shared organic chemistry's hexagon; it now has a molecule icon. The sweep fails if two
  tools in an app share an icon, and if a calculator's line runs past 40 characters.
- **Loader:** the start screen now says "Opening unitsFlow…", "Opening businessFlow…" or "Opening chemistryFlow…"
  (it said "Opening convertFlow section app…" in every app). Tool screens that load show the same spinner, with the
  tool's name, in place of a plain "Loading…".
- **Settings:** the same sections as unitsFlow (Appearance, Region where it applies, Your data, About), plus:
  - Calculators (businessFlow, chemistryFlow): **Remember my values**, on by default. Each calculator opens with the
    numbers last typed into it. Turning it off clears what was kept.
  - Live data (businessFlow): **Live exchange rates**, on by default. Off stops the currency converter from going
    online and says so; nothing else in the app uses the internet.
  - Lab (chemistryFlow): **Temperature unit** (Kelvin, °C, °F) for the periodic table's states and its melting and
    boiling points, and **Lab timer sound**.
