# Section apps: release runbook

How one convertFlow section app (unitsFlow, businessFlow, …) goes from the repo to Google Play review.
Replace `<flavor>` with the section id (`units`, `business`, …). Steps marked **(you)** need your accounts,
keys or declarations and are never done by an agent.

## 0. Before the week starts
- Brand kit for the app is in place: `src-tauri/flavors/<flavor>/` (launcher layers), `src/assets/flavor/<flavor>/`
  (hero, hero-dark, logo), `store-assets/<flavor>/` (icon, feature graphic, frames, LISTING.md).
- `src-tauri/tauri.<flavor>.conf.json` exists with its own `identifier` (`live.convertflow.<flavor>`) and `productName`
  (small first letter, capital F: `unitsFlow`).
- The section's accent, tint and any hidden tools are set in `src/lib/flavor.ts` (`BRANDS`, `HIDDEN`).

## 1. Build the web bundle
```bash
npm ci
npm test                                  # vitest: whole suite, including src/__tests__/flavor-<flavor>.test.ts
node scripts/build-flavor.mjs <flavor>    # → dist-flavor/<flavor>/ (pruned to the section's chunks)
```
Check the printed size and chunk count; a big jump means a group was not pruned.

## 2. End-to-end test in a browser (no phone needed)
Serve `dist-flavor/<flavor>/` and drive it at phone size (360 × 640, 3× scale) with Playwright:
every tool, every mode or converter with its default values, search, favourites, history, settings,
light and dark. Fail on any console error or on a screen that shows an error. This is the same sweep
as `scripts/qa-android.py`, run against the bundle instead of a phone.

Two commands do this today:
- `FLAVOR=<flavor> npm run test:flavor` runs every screen in jsdom and fails on an error, a missing result or the
  phone readability rules (`e2e/phone-check.ts`: no text under 12 px, nothing wider than a 360 px screen unless it
  zooms to fit, buttons and fields at least 40 px tall).
- `node scripts/phone-check.mjs <flavor>` runs the same readability rules in real Chromium at 360 × 780 (needs
  Playwright on your Mac). jsdom works from the CSS; this one measures real layout, so it has the last word.
- `npm run test:flavors` runs every e2e check for every branded app (list in `docs/flow-app-standards.md`).
- Screenshots for a visual check, from the built bundle (needs Playwright, or `CHROME_PATH` set to a Chrome):
  - `node scripts/visual/shots.mjs <flavor> dist-flavor/<flavor> shots/<flavor> full` takes Home at 360 × 800 and
    412 × 915, the tab pages and every tool's first screen, in light and dark (`THEMES=dark` for one theme), and
    flags anything past the screen edge or cut off.
  - `node scripts/visual/target.mjs <flavor> dist-flavor/<flavor> shots dark "Tool name|Screen name|file"` takes one
    screen at full length, for charts and drawings.
  - `TZ_ID=Australia/Brisbane AT=2026-12-25T18:00+10:00 node scripts/visual/home.mjs <flavor> dist-flavor/<flavor> home.png light 360 800` takes
    Home in a chosen time zone, to check the greeting.

## 3. Build the Android app
```bash
npx tauri android init --config src-tauri/tauri.<flavor>.conf.json       # once per flavor; src-tauri/gen is not committed
node scripts/apply-android-icons.mjs <flavor>      # launcher icon (needs macOS sips)
node scripts/apply-android-native.mjs <flavor>     # MainActivity bridge; removes INTERNET unless the flavor is in ONLINE_FLAVORS
node scripts/apply-android-signing.mjs <flavor>    # release signing from ~/.convertflow-keys/<flavor>/
npx tauri android build --aab --config src-tauri/tauri.<flavor>.conf.json
```
- **(you)** Upload key: create `~/.convertflow-keys/<flavor>/upload.jks` and `keystore.properties` once per app.
  Keep them out of the repo and backed up. Use Play App Signing, so Google holds the app signing key.
- Version: bump `version` in `tauri.<flavor>.conf.json` for every upload; Play rejects a reused version code.

## 4. Test on a phone
- Install a debug build on a phone or emulator and run `python3 scripts/qa-android.py <flavor>`
  (add the flavor to its `PKG` map first). Needs adb and WebView debugging.
- Airplane mode: every offline tool still works; online screens (businessFlow's currency converter) show the
  no-connection message. Then turn the network on and check they load.
- Files: an invoice PDF and a feed save through the share sheet (Files, Drive, email).
- Back button, rotation, text size Extra large, dark mode, a small phone (360 dp wide) and a tablet.

## 5. Store screenshots
- `python3 scripts/store-screenshots.py <flavor>` drops phone captures into the frames
  (screen area in `store-assets/<flavor>/Placement.txt`). Its click flow is written for unitsFlow;
  give each new flavor its own flow (which tools to open, what to type).
- Or capture the same screens from the browser run in step 2 at 1080 × 1920 and frame them the same way.
- Play needs 2 to 8 phone screenshots; 7-inch and 10-inch tablet screenshots help the listing show on tablets.

## 6. Closed testing **(you)**
Your Play account is personal and was made after Nov 2023, so every new app needs a closed test with at
least 12 testers opted in for 14 days in a row before you can apply for production.

**Once, for all apps**
1. Create a Google Group for testers (for example convertflow-testers@googlegroups.com), set so anyone with the link can join.
2. Recruit 15 to 20 people with Android phones (spares cover anyone who drops out). Send them
   `docs/android/TESTER-INVITE.md`. They join the group once and are invited to every app after that.

**Per app, in the week its closed test starts**
1. Play Console → the app → Testing → Closed testing → Create track (or use the default Alpha track).
2. Testers: add the Google Group's email address.
3. Countries: the same countries you plan for production.
4. Upload the signed AAB, add release notes, and roll out to the closed track. Google reviews this release first.
5. Copy the track's opt-in link (Join on Android / Join on the web) and send it to the group with the app's name.
6. Check the tester count in Play Console after a few days; chase anyone who has not opted in.
7. Day 14 or later, with 12 or more testers still opted in: Dashboard → Apply for production. Answer Google's
   questions about the test (how testers were found, what feedback changed, why it is ready).

Pipeline: one app enters closed testing each week, so from the third week two or three tests overlap
with the same testers. Each app needs the testers opted in for its own 14 days.

## 7. Store listing and app content **(you)**
1. Create the app: name, default language, App (not game), Free.
2. Store listing: paste from `store-assets/<flavor>/LISTING.md`; upload icon (512), feature graphic (1024 × 500), screenshots.
3. App content: privacy policy URL, app access, ads, content rating, target audience, data safety,
   government app, financial features, health. Drafts are in LISTING.md; the answers are your declarations.
   These must be complete before the closed test release can roll out.

## 8. Production **(you)**
After Google grants production access: Production → Create release → reuse the tested AAB (or a newer
version) → release notes → **Send for review**.

## 9. After review
- Watch Play Console for the review result and pre-launch report (crashes, accessibility).
- Tag the commit: `git tag <flavor>-v<version>`.
