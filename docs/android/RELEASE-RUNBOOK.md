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

## 3. Build the Android app
```bash
npx tauri android init --config src-tauri/tauri.<flavor>.conf.json       # once per flavor; src-tauri/gen is not committed
node scripts/apply-android-icons.mjs <flavor>      # launcher icon (needs macOS sips)
node scripts/apply-android-native.mjs <flavor>     # MainActivity bridge, removes INTERNET permission
node scripts/apply-android-signing.mjs <flavor>    # release signing from ~/.convertflow-keys/<flavor>/
npx tauri android build --aab --config src-tauri/tauri.<flavor>.conf.json
```
- **(you)** Upload key: create `~/.convertflow-keys/<flavor>/upload.jks` and `keystore.properties` once per app.
  Keep them out of the repo and backed up. Use Play App Signing, so Google holds the app signing key.
- Version: bump `version` in `tauri.<flavor>.conf.json` for every upload; Play rejects a reused version code.

## 4. Test on a phone
- Install a debug build on a phone or emulator and run `python3 scripts/qa-android.py <flavor>`
  (add the flavor to its `PKG` map first). Needs adb and WebView debugging.
- Airplane mode: every tool still works (the app has no internet permission).
- Back button, rotation, text size Extra large, dark mode, a small phone (360 dp wide) and a tablet.

## 5. Store screenshots
- `python3 scripts/store-screenshots.py <flavor>` drops phone captures into the frames
  (screen area in `store-assets/<flavor>/Placement.txt`). Its click flow is written for unitsFlow;
  give each new flavor its own flow (which tools to open, what to type).
- Or capture the same screens from the browser run in step 2 at 1080 × 1920 and frame them the same way.
- Play needs 2 to 8 phone screenshots; 7-inch and 10-inch tablet screenshots help the listing show on tablets.

## 6. Play Console **(you)**
1. Create the app: name, default language, App (not game), Free.
2. Store listing: paste from `store-assets/<flavor>/LISTING.md`; upload icon (512), feature graphic (1024 × 500), screenshots.
3. App content: privacy policy URL, app access, ads, content rating, target audience, data safety,
   government app, financial features, health. Drafts are in LISTING.md; the answers are your declarations.
4. Closed testing track: upload the AAB, add the tester list (at least 12 people if your account needs it),
   start the test. Testers must stay opted in for 14 days in a row.
5. After 14 days: apply for production access, answer Google's questions, then create the production
   release with release notes and **Send for review**.

## 7. After review
- Watch Play Console for the review result and pre-launch report (crashes, accessibility).
- Tag the commit: `git tag <flavor>-v<version>`.
