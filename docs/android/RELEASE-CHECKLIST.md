# Release checklist: <appName> v<version>

Copy per release. Tick in order; **(you)** items are yours.

## Code and build
- [ ] Branch merged and up to date with main
- [ ] `npm test` passes
- [ ] `npm run test:flavors -- <flavor>` passes, and the app meets every rule in `docs/flow-app-standards.md`
- [ ] `node scripts/build-flavor.mjs <flavor>` succeeds; bundle size noted: ____ MB
- [ ] Browser end-to-end sweep: every tool and mode opens and gives a result, no console errors, light and dark
- [ ] Online screens say they need a connection; the internet permission is kept only for apps with online screens
- [ ] Files the app makes save or share on the phone
- [ ] `version` bumped in `src-tauri/tauri.<flavor>.conf.json`

## Android
- [ ] **(you)** Upload key present in `~/.convertflow-keys/<flavor>/`
- [ ] icons, native bridge and signing scripts applied
- [ ] Signed AAB built
- [ ] Installed on a phone: launches, launcher icon right in light, dark and themed mode
- [ ] `qa-android.py` passes on the phone
- [ ] Airplane mode: offline tools work; online screens show the no-connection message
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

## Closed test **(you)**
- [ ] Testers Google Group added to the closed track
- [ ] Signed AAB rolled out to the closed track; Google's review of it passed
- [ ] Opt-in link sent to the group
- [ ] 12 or more testers opted in (count: ____ on ____)
- [ ] 14 days passed with 12 or more still opted in (start: ____, day 14: ____)
- [ ] Applied for production; Google's questions answered
- [ ] Production access granted

## Release **(you)**
- [ ] Production release created with release notes
- [ ] Send for review
- [ ] Review passed; tag `<flavor>-v<version>`
