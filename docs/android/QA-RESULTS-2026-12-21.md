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
