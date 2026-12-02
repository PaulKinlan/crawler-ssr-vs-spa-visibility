# Crawler SSR vs. SPA Visibility

Standalone Cloudflare Worker workbench (Track 8: `platform-observability`) for auditing what non-rendering HTTP crawlers (`ClaudeBot`, `GPTBot`, `CCBot`) extract from raw HTML versus what interactive browsers render after JavaScript executes.

## Hypothesis

- **Claim:** Fetching raw HTML with a non-JS HTTP client and parsing it with streaming `HTMLRewriter` for empty application mounts (`#root`, `#app`, `#__next`, `<app-root>`) plus visible prose word count predicts non-rendering training-crawler blindness.
- **Confirm Signal:** Comparing `/fixtures/ssr` against `/fixtures/empty-spa` shows `0` visible wire words inside `<div id="root"></div>` while the browser preview iframe renders ~185 words after `/fixtures/empty-spa.js` runs—mirroring empirical findings in [URLs in Models](https://aifoc.us/influencing-model-output-with-urls/) (`6%` bare-URL recall on 31 client-rendered pages vs. `55%` on 60 server-rendered sources; `0.45%` empty-mount floor across `1.04M` Common Crawl pages, rising to `2.5%–2.8%` among top-10k domains).
- **Falsify Signal:** `/fixtures/streaming-falsify` pairs an empty `#root` mount with deferred server-rendered prose inside `<template hidden>` and serialized React Flight / `__NEXT_DATA__` payloads—causing naive empty-mount regexes to report a false-positive SPA shell and naive tag-strippers to count JSON keys as prose.

## Endpoints

- `GET /` — Interactive workbench UI (`?embed=1` collapses header/hero chrome and posts `aifocus:lab-height`).
- `GET /fixtures/ssr` — Pure zero-script SSR specification fixture (`SSR Content-Rich`).
- `GET /fixtures/hydration-heavy` — Visible SSR prose plus large `__NEXT_DATA__` and JSON-LD payloads (`Hydration-Heavy RSC/JSON`).
- `GET /fixtures/empty-spa` — Empty `<div id="root"></div>` in raw HTML; renders ~185 words client-side (`Empty Client SPA Shell`).
- `GET /fixtures/streaming-falsify` — Empty `#root` + `<template hidden>` SSR prose + React Flight JSON (`Streaming/Deferred Ambiguous`).
- `POST /api/audit-fixture` — Runs the streaming `HTMLRewriter` auditor against any built-in fixture.
- `POST /api/audit-url` — SSRF-hardened (`src/ssrf.ts`) non-JS HTTPS fetcher + streaming auditor (blocks private RFC1918, loopback, link-local, CGNAT, metadata `169.254.169.254`, IPv6 literals, non-HTTPS schemes, and unsafe `redirect: "manual"` hops).
- `POST /api/analyze-html` — Runs the streaming auditor on pasted raw HTML (512 KiB cap).
- `GET /api/fixtures` & `GET /api/health` — Fixture catalog, empirical baseline, and parser status.

## Verification

```bash
npx wrangler types
npm run check
npx wrangler deploy
```

## Primary Sources

- [URLs in Models (`aifoc.us/influencing-model-output-with-urls/`)](https://aifoc.us/influencing-model-output-with-urls/)
- [UA Tracer (`uatracer.com`)](https://uatracer.com/)
- [ChromeStatusLite (`chromestatuslite.com`)](https://chromestatuslite.com/)
- [Cloudflare Workers HTMLRewriter API](https://developers.cloudflare.com/workers/runtime-apis/html-rewriter/)
- [IETF AI Preferences (`aipref`) Working Group](https://datatracker.ietf.org/wg/aipref/about/)
