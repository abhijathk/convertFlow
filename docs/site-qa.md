# ConvertFlow site checks

Run `npm test -- --maxWorkers=2` and `npm run build`. Serve the generated site with `npm run preview -- --host 127.0.0.1 --port 4349` and use a second terminal for the browser check.

```sh
node scripts/site-smoke.mjs http://127.0.0.1:4349
```

Use Node 22 or later and Chrome or Chromium. Set `CHROME` to the browser executable if needed. The script creates a temporary browser profile and removes it on exit. Use `SETTINGS_ONLY=1` to focus on the settings flow.

## Coverage

- Home search, examples, category filtering, favourites, public information pages, comparison pages and design previews
- App startup with the HTTP cache cleared and service worker bypassed, followed by a return visit with normal caching
- All visible web settings sections at desktop width and at 320, 360 and 390 pixels, including a check that only one section renders at once
- Session-only provider key handling with a dummy value, search, keyboard dismissal, reset and undo
- Data example loading, Chunk and Data Editor startup, CSV pivot with a generated two-row file, Sheet opening and return, embedded and standalone Writer, Notepad, Video and Image Editor startup

The browser checks exercise representative paths. They do not verify every tool, external accounts, USB hardware, desktop-only controls, physical mobile devices or other browser engines. Local paint and load timings depend on machine load and exclude real network latency. A load event can precede workspace readiness.

## Automated test run

The full Vitest run passed 1,832 of 1,834 tests. The chemistry suite exceeded its time limit and the tool description check found three missing entries. Both suites passed on a separate single-worker run covering all six tests in those files.

## Local production results

Astro built 17 routes. Both final Chrome runs passed all 29 checks with no recorded runtime exceptions or same-origin HTTP errors. The static scan found 101 distinct local file and page targets across 21 index files, including auxiliary editors and a QA copy. All resolved after correcting the QA favicon.

On the last run the desktop home load event fired at 688 ms. With a cleared HTTP cache and service worker bypassed, the app first painted content at 236 ms, fired its load event at 369 ms, and exposed the Convert example button by 890 ms. The return visit opened the Sheet file page by 3,176 ms. These measurements use the browser navigation clock. Different destinations and the mounted editors in the return visit make the two app samples unsuitable for a direct cache comparison.

The development server returned HTTP 504 for the Astro developer toolbar during local checks. The production build does not load this development module.
