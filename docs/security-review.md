# ConvertFlow web security review

## Scope and evidence

This local review covers the browser app, shared tool framework, offline cache, subscription function and embedded editors. The tool policy tests iterate over the generated registry. They check that each definition has a renderer, that designated sensitive tools reject persisted transfers and that conventional tool input keys are excluded from portable backups. They do not execute every operation, custom persistence path or third-party library in each tool.

| Surface | Controls checked or changed | Remaining work |
| --- | --- | --- |
| Home, Settings and shared navigation | Referrer suppression, framing restrictions, form and base URL restrictions, credential field isolation and selective deletion | Replace inline script allowances with hashes or nonces after testing generated Astro scripts |
| Data, Chunk, Data Editor and Tools | Credential backup exclusions, old sensitive input cleanup, bounded archive reads in the shared ZIP reader | Review libraries with independent archive parsers. Data files and drafts can contain private text even when API settings are excluded |
| Word, Notepad and Image Editor | Theme messages require the expected parent window and site origin. Startup is exercised in Chrome | Compiled editor binaries and document parsers have not been independently audited |
| Sheet Editor | Workspace and backup handling, basic browser startup | Review spreadsheet exchange with third-party apps and formula handling separately |
| Video | Helper pairing credentials can be erased. Fetch uses a fixed loopback URL without redirects, cookies or referrers. New users must initiate setup | Verify with an actual paired helper and OS permissions before release |
| JavaScript and Python tools | Separate sandbox origins, limited resources, checked message sources or private message channels, explicit Python file download requests | Test third-party Python packages in supported browsers. User code can still consume CPU and memory. Do not run untrusted programs |
| Lottie and archive tools | Expression-free animation player, embedded image checks and limits on shared ZIP entries | Animated files depending on expressions or external assets may display differently. Limits do not apply to unrelated readers |
| Service worker | Private and no-store responses, authenticated requests, range requests and API routes excluded from caching. Query-specific pages cannot replace the offline shell | Check the active worker after deployment and verify offline recovery |
| Subscription function | Same-origin browser checks, JSON and size validation, private error handling, provider timeout and redirect protection | Origin checks do not authenticate non-browser clients. Enforce rate limits and confirmed opt-in at the deployed endpoint |

## Release checks

- Run the production build and confirm the output contains `_headers` and `.assetsignore`. The Cloudflare Workers asset exclusions cover local QA files, Python bytecode and source maps. Other servers may ignore those files. Keep those artifacts out of any alternative release package.
- Confirm the hosting configuration actually routes the subscription function. The repository contains a Workers static assets configuration and a Pages-style functions directory. Verify the live responses and provider settings in the deployment environment.
- Verify security headers on the public origin, HTTPS redirects, account MFA, deploy-token scope, rate limits and server log retention. None can be established by a local build alone.
- Keep provider keys session-only when possible. Remembered keys and helper codes use browser storage and are readable by scripts on this origin. Do not distribute application secrets in JavaScript, WebAssembly, public assets or desktop packages.
- Review dependency advisories and third-party CDN imports before release. The package lock integrity check covers the presence of checksums and HTTPS URLs only. It does not establish software provenance or patch status.
- Browser code can be inspected and modified on a user's device. Enforce any paid entitlements, authorisation and privileged operations on a trusted service. Sign distributed desktop builds and updates separately.

## Reproduction

Run the focused suites from the repository root using a shell with brace expansion.

```sh
node_modules/.bin/vitest run src/__tests__/{security-controls,tool-security-policy,tool-workflows,settings-registry,workspace,pdf-core2,writer-settings,video-args,download-cmd}.test.ts --maxWorkers=2 --testTimeout=90000
```

Serve the production build on a loopback address with the global headers from `public/_headers` applied. Run the Chrome checks with Node 22.13 or later, replacing the port if needed.

```sh
SECURITY_CHECKS=1 node scripts/site-smoke.mjs http://127.0.0.1:4353
```

The isolated worker check runs a local message round trip with a test worker. It does not download or evaluate third-party Python packages. Check browser log messages alongside the pass count.

## Local verification record

- 411 tests passed across nine focused suites, including a policy case for each of 340 tool definitions.
- The final Astro build emitted 17 pages. Both hosting control files matched the source versions.
- 32 Chrome checks passed against the local build with the global response headers applied. The corrected run followed the default Home launch into Convert and recorded no browser errors. It included a console round trip in the JavaScript playground, opaque worker messaging, local animation rendering and workspace startup.
- All 783 resolved package lock entries used HTTPS and included an integrity value. This was a metadata check only.

No deployment, live account testing, attack simulation, native desktop build audit, provider calls or physical hardware testing was performed.
