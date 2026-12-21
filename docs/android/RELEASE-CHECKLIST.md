# Release checklist: <appName> v<version>

Copy per release. Tick in order; **(you)** items are yours.

## Code and build
- [ ] Branch merged and up to date with main
- [ ] `npm test` passes
- [ ] `node scripts/build-flavor.mjs <flavor>` succeeds; bundle size noted: ____ MB
- [ ] Browser end-to-end sweep: every tool and mode opens and gives a result, no console errors, light and dark
- [ ] Hidden tools are really hidden (nothing that needs the internet)
- [ ] `version` bumped in `src-tauri/tauri.<flavor>.conf.json`

## Android
- [ ] **(you)** Upload key present in `~/.convertflow-keys/<flavor>/`
- [ ] icons, native bridge and signing scripts applied
- [ ] Signed AAB built
- [ ] Installed on a phone: launches, launcher icon right in light, dark and themed mode
- [ ] `qa-android.py` passes on the phone
- [ ] Airplane mode: every tool works
- [ ] Back button, text sizes, small phone and tablet checked

## Store listing
- [ ] Title (30), short description (80), full description (4000) pasted from LISTING.md
- [ ] Icon 512 × 512, feature graphic 1024 × 500
- [ ] 2 to 8 phone screenshots with real app screens in the frames; tablet screenshots
- [ ] Release notes (500)
- [ ] Privacy policy URL opens and covers the Android apps

## App content **(you, your declarations)**
- [ ] App access: all functions available without sign-in
- [ ] Ads: none
- [ ] Content rating questionnaire
- [ ] Target audience and content
- [ ] Data safety form
- [ ] Government app, financial features, health declarations

## Release **(you)**
- [ ] Closed test started; at least 12 testers opted in; 14 days done (if your account needs it)
- [ ] Production access granted
- [ ] Production release created with release notes
- [ ] Send for review
- [ ] Review passed; tag `<flavor>-v<version>`
