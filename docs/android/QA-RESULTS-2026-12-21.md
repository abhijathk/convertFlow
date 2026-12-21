# QA results, 21 Dec 2026 (cloud build, branch feat/businessflow-kit)

| Check | unitsFlow | businessFlow |
|---|---|---|
| Unit tests (`npm test`) | 2,531 of 2,531 pass (whole suite) | same run |
| Web bundle (`build-flavor.mjs`) | builds, 9.9 MB, 39 of 468 chunks | builds, 10.1 MB, 41 of 468 chunks |
| Shell sweep (`FLAVOR=<flavor> npm run test:flavor`) | 12 tools, 94 screens, 0 problems (also on main) | 10 tools, 64 screens, 0 problems after the text box fix |
| Android build | not run: Google's Android download host is blocked here | not run |
| Phone test (`qa-android.py`) | yours, on a phone or emulator | yours; qa-android.py's passes are written for converters |
| Store screenshots | yours (`store-screenshots.py units`) | yours (`store-screenshots.py business`, flow added) |

**businessFlow scope:** it is convertFlow's whole Business & Finance section (category `business`), 12 tools.
In: mortgage and home, auto loan and lease, finance and interest, retirement, tax and paycheck, debt, depreciation
and budget (its currency converter mode hidden: it fetches live rates), margin and break-even, ad metrics, salary
and freelance. Out for now: the invoice and document generator (needs its own screen and a way to save PDFs on
Android) and the podcast feed, RSS reader and invoice tool (the reader needs the internet; the feed builder and
invoice need file saving).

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
