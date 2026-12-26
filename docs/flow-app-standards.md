# Flow app standards

Every convertFlow section app (unitsFlow, businessFlow, chemistryFlow, hardwareFlow and every app after them) follows
these rules. Almost all of them live in shared code, so a new app gets them by being built with
`node scripts/build-flavor.mjs <section>`. The few things each app supplies are listed under "Per app".

Check a new app with `npm run test:flavors`, which runs every check below for every branded app.

## Per app (the only things a new app adds)

- **Name:** first letter lowercase and a capital F in Flow, like `unitsFlow`, `businessFlow`, `chemistryFlow`
  (`NAMES` in `src/lib/flavor.ts`).
- **Brand:** accent, result tint and focus colour (the keypad's Next and Done keys use the tint and accent), in light and dark, plus the count label
  (`BRANDS` in `src/lib/flavor.ts`). Adding the app here also adds it to `npm run test:flavors`.
- **Brand kit:** logo, launcher icons (light, dark, themed), feature graphic and Play screenshots
  (`scripts/brand-kit-<section>.py`, `scripts/apply-android-icons.mjs`, `scripts/store-screenshots.py`).
- **Listing pack:** Play title, short and full description, privacy text and tester invite (`docs/android/`).
- **Tools:** every tool of the section is included unless it can't work on a phone; anything left out is listed in
  `HIDDEN` in `src/lib/flavor.ts` with the reason. Screens that need the internet go in `ONLINE_MODES`.
- **Short names:** a tool whose site name is too long for a phone's page title gets a shorter app name in `TOOL_NAME`
  (`src/lib/flavor-briefs.ts`), next to its short line in `TOOL_BRIEF`.
- **Settings:** every Flow app has its own Settings section, named for its field (Units, Invoices, Lab, Electronics,
  Security), between the shared Calculators and Your data sections. Its settings set the defaults that people in that
  field change most (their measurement system, payment terms, pressure unit, resistor series, password rules), so the
  tools open the way they work. Show a new section as a mockup in light and dark and get it approved before building.
  The settings and what they change live in `src/lib/app-settings.ts` (unit pairs, number format, tool defaults,
  how values are written, which results are secrets); the section markup is in `MobileShell.svelte`'s Settings tab.

## Shared behaviour (automatic for every app)

### Look and feel
- The same UI kit and screens as unitsFlow; only the accent colours, logo, graphics and icons change.
- **Loader and Settings** match unitsFlow: theme (System, Light, Dark), text size, app keypad switch, haptics.
- **Each tool and screen has its own icon**; no two tools in an app share one.
- **Short lines:** the line under each tool or screen name stays within 40 characters, like unitsFlow's.
- **No app icon in the top-right corner** of any page; the top right holds only the theme button.
- **Rounded fields and buttons:** text fields and pickers 18 px, buttons 25 px, round 44 px steppers, a coloured
  focus ring on the active box.
- **Pickers in the app's style:** option lists open the app's own sheet; drop-downs, date and file pickers inside
  interactive tools use the app's colours, radius and dark mode, never the browser's grey look.
- **Dark mode drawings:** charts, plots, molecules, mechanisms and timing diagrams use light lines on dark panels.
- **Text alignment:** money and numbers stay on one line in tables; only row names wrap. Labels end without a colon.

### No generic look
A Flow app should look designed for its job, not like a template. So:
- **One colour family per app:** icon chips use the app's own tint with its accent icon; no rotating rainbow of
  pastel chips. Tools are told apart by their icons, which are all different.
- **No decoration without a job:** no arrow badges on cards that are already tappable, no frosted-glass blur behind
  sheets, no gradients, glows, sparkles or emoji in the interface.
- **Plain lists inside a tool:** the screens of a tool are a text list under its group headings, without the tool's
  icon repeated on every line.
- **Real words:** labels and empty states say what to do ("Tap the star at the top of a tool to keep it here"),
  never filler such as "Welcome back" or vague marketing lines.
- **Colour means something:** the accent marks what you can act on, red only means delete, and results use the
  app's tint.

### Home page
- The **app's name** opens the page in small text (20 px), written as the naming rule says (`unitsFlow`): the toolset
  part in the normal text colour (black in light mode, white in dark) and **Flow in the app's accent colour**. No
  greeting and no app icon in the corner.
- A hero with the section badge and a one-line pitch only: **no counts** of tools, calculators or units, and no button.
- The hero graphic has a **transparent background**, so it sits on the page's own colour in light and dark
  (brand kits draw it without a fill; `scripts/hero-transparent.py` clears an existing one).
- Popular tools in equal-height cards, each with a strip of the app's soft tint across the top (about a third of
  the card) holding the tool's icon in the accent; only these cards get the strip. Then "Pick up where you left off"
  for the tool left open.

### Navigation
- The bottom menu moves between Home, Tools, Saved, History and Settings. **No back arrow** on those pages.
- An **opened tool has a back arrow** that leads to All tools; phone Back does the same.
- **A tool and all its values stay as they were** when you visit another tab and come back.
- Opening a tool from Home or Saved puts it in the Tools tab.

### Forms and keyboards
- **App keypad:** number, hex and measurement boxes open the app's own keypad with only the keys that box takes:
  digits and a point; minus only where a value can be negative; no point for whole numbers; A to F for hex;
  p, n, µ, m, k, M, G for shorthand like 4.7k or 10n, plus R for resistor codes; and delete, Next and Done.
  The keyboard key switches to the phone's keyboard, and Settings can turn the app keypad off
  (`keyboardFor` in `src/lib/toolkit/field-rules.ts`, `src/components/flavor/Keypad.svelte`).
- Names, notes and other text open the phone keyboard with sentence capitals.
- **Next and Done** move from box to box; Done on the last box closes the keypad and scrolls to the result.
- A **"see the result" button** shows the headline result while the result is below the screen.
- Decimal commas, minus signs and thousands separators are accepted when typed.

### Results and validation
- **Full web detail on phone screens:** headline, every table with all its columns, donut, chart, schedule and the
  About text, as the web app shows them.
- **Box limits:** a value past a box's limit shows a red line under the box and no result until it fits;
  an empty box asks for a value; whole-number boxes say so; impossible values (negative mass, below absolute zero,
  letters in a number box, a dilution that concentrates) get a plain message (`src/lib/toolkit/field-rules.ts`,
  `rangeProblem` and `emptyNumber` in `src/lib/toolkit/run.ts`).
- Results never show NaN, Infinity, undefined or null.
- Card interest is added daily (APR ÷ 365), as card companies do.

### Professional mode

- One **Professional mode** switch in Settings › Advanced, **off by default**. With it off, every tool screen looks and
  calculates exactly as before (checked by `e2e/pro-mode.test.ts`).
- Under the switch: significant figures (Auto, 3, 4, 6, 8), scientific notation for very large and very small results,
  show sources, a Batch conversion switch in converter apps (off by default), the app's own extras, and its reference data with the date it was last checked.
- On a tool screen: the source and check date under the result; a **How this was worked out** card with the formula and
  steps built from the real numbers (tools add `calc.working`; others list the inputs used); a small copy icon in that
  card copies the result, its units, the working and the source. No CSV or PDF export.
- Options marked `proOnly` (tax year, part tolerances) only show while the mode is on; their defaults apply otherwise.
- Every tool needs a line in `src/lib/pro/sources.ts`, and the app needs `APP_DATA` and `APP_EXTRAS` entries. Update
  `CHECKED` at each yearly data check.
- Uncertainty follows GUM: standard uncertainties combine in quadrature, shown to two significant figures with the value
  to the same decimal place. IUPAC atomic weights A(U) and intervals are read as uniform distributions (IUPAC 2018).
- Extras so far: unitsFlow batch conversion and custom units; businessFlow tax year picker, side-by-side scenarios and a
  general-information note; chemistryFlow atomic and molar mass uncertainty, isotopes and CAS numbers; hardwareFlow
  tolerance ranges on LED, divider, RC and 555 results.

### Professional mode on Home
- With the mode off, Home shows one slim card under search: "Professional mode · Sources and precision", a switch and a
  close button. It goes away for good once the mode is turned on or the card is closed (`proHint` in storage).
- With the mode on, a small "Pro" tag sits beside the app name; tapping it turns the mode off. Settings keeps the switch.

### Layout rules from the 26 Dec review
- Page titles on sub-pages sit left-aligned beside the back arrow at 16 px, so long names take two lines, not three.
- Popular tool names may use up to four lines; never cut a tool's name short.
- The Home banner headline stays within 52% of the width so it never runs into the illustration.
- Segmented choices must fit their labels with padding to spare (check "Extra large" at the largest text size).
- Table and column headings are never set in capitals, because that changes units (g/mol, mA, MHz).
- Percentages listed in a cell keep each symbol with its number (non-breaking space).
- Custom tool screens on a phone: no title repeated under the page bar, and panel buttons as one scrolling row of pills.

### Summary cards
- A picked item's summary card (like the periodic table's element card) shows a header (tile, name, category with a
  colour dot, one muted line of position facts), then a grid of labelled cells, one value per cell, two per row, long
  values full width so no row has a hole. No accent strip on the card. Tags and badges for lists (hazard signal word in
  red or amber), a one-row-each table for long lists, and a full-width "Full details" button at the bottom.

### Timers in the background

Android pauses the web view's timers while an app is in the background, so anything that must happen on time is
done by Android itself, through the `AndroidBars` bridge (`scripts/apply-android-native.mjs`,
`src/lib/android-native.ts`), with the web timer kept as the fallback in a browser:

- **Clearing copied secrets** (securityFlow): `copySecret` copies the secret marked sensitive, so Android 13 and
  later hide it in the clipboard preview, and a WorkManager job clears the clipboard after the set time.
- **Lab timers** (chemistryFlow): `timerSchedule` shows a countdown notification and sets an alarm that posts
  "finished" with a sound at the end time; `timerCancel` removes both. Running timers are saved with their end
  time, so leaving the screen or the app doesn't stop them.
- A new app that needs something to happen on time in the background adds it the same way.

### Professional mode on the website

The convertFlow website has the same Professional mode as the Flow apps: its switch and options are in Settings >
Tools (`proMode`, `proSig`, `proSci`, `proSources` in `src/lib/settings-extra.ts` and `settings-registry.ts`), and
each calculator shows the source line, "How this was worked out" with a copy button, scenario comparison and the
advice note for business tools (`src/components/toolkit/ProPanel.svelte`). A Professional feature added to the apps
goes on the website too.

### The website uses the tablet look

The convertFlow website (Home, the app at `/app`, and the Word and Sheet editors at `/writer`) uses the same design
as the tablet apps: a left rail on wide screens that becomes a bottom bar on phones, white cards with a tinted band
on a soft grey page, rounded fields, pill buttons with a dark primary, and Inter for the interface. It all lives in
`src/styles/tablet.css`, loaded only by those pages, so the phone and tablet apps keep their own styles.

- Components use `var(--r-s, 4px)` and `var(--r-m, 6px)` for corner radii; the website sets them larger, everywhere
  else the fallback keeps the old value. New components follow the same pattern.
- Every tool goes through a shared view (calculator, text in and out, file, LLM utility or interactive), so a new tool
  gets the look with nothing extra. A tool with its own view uses the shared tokens (`--surface`, `--field`, `--tint`,
  `--dark`) instead of fixed colours.
- The Image Editor and Notepad are compiled apps drawn on a canvas; only the frame around them follows this file.
- The side panel uses the brushFlow icon (small version, own colours in every state) for the Image Editor; the other side panel icons are plain line icons.

## Checks that run for every app

`npm run test:flavors` builds nothing and runs, for each app in `BRANDS`:

| Check | File |
| --- | --- |
| Every tool and screen opens and gives a result, no console errors | `e2e/flavor-shell.test.ts` |
| Phone check: text size, nothing wider than the screen, tap sizes | `e2e/phone-check.ts` |
| Distinct icons and short lines | `e2e/shell-sweep.ts` |
| No NaN, Infinity, undefined or null in any result | `e2e/shell-sweep.ts`, `e2e/logic-fuzz.test.ts` |
| Navigation, back arrow and values kept across tabs | `e2e/flavor-nav.test.ts` |
| Home page: app name with Flow in the app colour, no corner icon or counts, resume row | `e2e/home.test.ts` |
| App keypad opens, types and closes | `e2e/keypad.test.ts` |
| Hand-checked reference results | `e2e/reference-values.test.ts` |
| Result layout (tables, money, steps) | `e2e/phone-calc.test.ts` |
| Professional mode: off changes nothing; on adds sources, working, copy and extras | `e2e/pro-mode.test.ts` |

`npm test` also covers, across all tools of every section: box rules (`field-rules.test.ts`), keys for each box
(`keyboard.test.ts`) and Professional mode accuracy
(`pro-format.test.ts`, `pro-tools.test.ts`).

## Visual tests

Before each release, take screenshots of the web build at 360 × 800 and 412 × 915 in light and dark: Home, the tab
pages and every tool's first screen, plus the dark-mode drawings. Look for overlap, cut-off text, spacing and colour
problems. The screenshot scripts and how to run them are in `docs/android/RELEASE-RUNBOOK.md`.

## Release

Follow `docs/android/RELEASE-CHECKLIST.md`. The signed build, the Play Console sign-in, every declaration and Send
for review are the owner's steps; signing keys stay on the owner's machine.

## The new web Image Editor follows brushFlow

- The website's new Image Editor (`public/brushflow-editor/`) uses the brushFlow design, colours, tool groups, icons and wording exactly, and the brushFlow engine (public PhotoCraft 0.24.6, unchanged).
- Inside the editor, the brushFlow colours apply whatever accent the website uses; the editor follows the website's light or dark setting.
- Every existing PhotoCraft tool behaves exactly as before on photos and normal layers. Real paint features only change behaviour on paint layers, and stay out until they are reviewed.
- It is a preview behind the setting "New Image Editor (preview)" (or `?editor=new`) until it passes the brief's tests. The name stays Image Editor.
- Decide input per event from `pointerType`. After a pen is used, fingers only pan, zoom and tap.
