export type FixtureId =
  | "ssr"
  | "hydration-heavy"
  | "empty-spa"
  | "streaming-falsify";

export interface FixtureDefinition {
  id: FixtureId;
  path: string;
  label: string;
  shortLabel: string;
  expectedClassification:
    | "SSR Content-Rich"
    | "Hydration-Heavy RSC/JSON"
    | "Streaming/Deferred Ambiguous"
    | "Empty Client SPA Shell";
  summary: string;
  headers: {
    "X-Robots-Tag": string;
    "Content-Usage": string;
  };
  renderHtml: () => string;
}

export const EMPIRICAL_BASELINE = {
  sourceUrl: "https://aifoc.us/influencing-model-output-with-urls/",
  csrRecallPercent: 6,
  csrSampleSize: 31,
  ssrRecallPercent: 55,
  ssrSampleSize: 60,
  commonCrawlSamplePages: 1_040_000,
  commonCrawlEmptyMountFloorPercent: 0.45,
  commonCrawlTop10kShellRateRange: "2.5% - 2.8%",
  averageShellHtmlKb: 53,
  verifiedTrainingBots: [
    "ClaudeBot (fetches JS/CSS without executing JavaScript)",
    "GPTBot (fetches JS/CSS and parses CSS without executing JavaScript)",
    "CCBot (Common Crawl raw HTTP HTML archive)",
  ],
  verifiedRenderingBot:
    "OAI-SearchBot (executes classic scripts and ES modules via Chromium)",
};

function renderSsrFixtureHtml(): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>CSS Gap Decorations — Server-Rendered Feature Specification</title>
  <meta name="description" content="Server-rendered specification entry for CSS Gap Decorations in Grid, Flexbox, and Multi-column layouts without client-side JavaScript requirements.">
  <meta name="robots" content="index, follow">
  <link rel="canonical" href="https://chromestatuslite.com/feature/5157805733183488">
  <link rel="stylesheet" href="/fixtures/fixture.css">
</head>
<body data-fixture="ssr">
  <main class="fx-shell">
    <header class="fx-header">
      <span class="fx-badge fx-badge-ok">Pure SSR · 0 Scripts</span>
      <h1>CSS Gap Decorations (Feature 5157805733183488)</h1>
      <p class="fx-meta">Published in initial HTML · Modeled on chromestatuslite.com</p>
    </header>
    <article class="fx-article">
      <h2>Specification Summary</h2>
      <p>
        CSS Gap Decorations extends rule styling beyond multi-column layouts so authors can paint
        row and column dividers across CSS Grid, Flexbox, and Masonry containers using standard
        properties such as column-rule, row-rule, and rule-break without inserting extra wrapper elements.
      </p>
      <p>
        Because every paragraph, property name, and milestone status ships directly inside the initial
        HTTP response body, a non-rendering training crawler such as ClaudeBot, GPTBot, or CCBot
        extracts the complete technical description on the first byte stream without executing JavaScript.
      </p>
      <h2>Measured Delivery Properties</h2>
      <ul>
        <li>Wire payload carries semantic headings, prose paragraphs, and canonical metadata with zero client hydration bundles.</li>
        <li>Raw HTML visible word count matches browser-rendered DOM word count identically.</li>
        <li>HTTP response headers advertise explicit crawler policy via Content-Usage and X-Robots-Tag.</li>
      </ul>
      <h2>Browser Implementation Status</h2>
      <p>
        Blink ships the CSS Gap Decorations property family behind the experimental web platform
        features flag while CSS Working Group drafts stabilize shorthand syntax, outset offsets,
        and intersection behavior around spanned grid tracks. Publishing a static server-rendered
        mirror ensures technical specifications remain indexable by archival crawlers and text-only
        HTTP retrieval pipelines.
      </p>
    </article>
  </main>
</body>
</html>`;
}

function renderHydrationHeavyFixtureHtml(): string {
  const hydrationState = {
    props: {
      pageProps: {
        featureId: "5157805733183488",
        slug: "css-gap-decorations",
        title: "CSS Gap Decorations — Hydration-Heavy SSR Entry",
        summary:
          "This serialized __NEXT_DATA__ payload duplicates the full server-rendered article, revision history, specification links, and component tree props so a client runtime can hydrate interactive widgets.",
        sections: [
          {
            id: "overview",
            heading: "Overview",
            body: "Server-side rendering places readable prose in the HTML body while serializing an equivalent JSON copy inside __NEXT_DATA__ so client reconciliation avoids an immediate refetch.",
          },
          {
            id: "crawler-impact",
            heading: "Crawler Payload Ratio",
            body: "Non-rendering crawlers read the visible DOM paragraphs, yet hydration JSON and JSON-LD scripts dominate total wire bytes and inflate transfer size for archival captures.",
          },
          {
            id: "compatibility",
            heading: "Engine Tracking",
            body: "Chromium, WebKit, and Gecko standards positions, WPT test counts, intent-to-ship links, and milestone history are repeated inside the serialized state graph.",
          },
        ],
        revisions: Array.from({ length: 18 }, (_, index) => ({
          rev: index + 1,
          timestamp: `2026-06-${String((index % 28) + 1).padStart(2, "0")}T10:00:00Z`,
          milestone: 130 + index,
          status: index % 2 === 0 ? "Origin Trial" : "In Developer Trial",
          notes:
            "Serialized state snapshot duplicating specification metadata, owner contact fields, and feature flag descriptors for client hydration reconciliation.",
        })),
      },
      __N_SSP: true,
    },
    page: "/feature/[id]",
    query: { id: "5157805733183488" },
    buildId: "fixture-hydration-2026-12",
    isFallback: false,
  };

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "TechArticle",
    headline: "CSS Gap Decorations — Hydration-Heavy SSR Entry",
    description:
      "Server-rendered article with visible prose accompanied by large __NEXT_DATA__ and JSON-LD script blocks.",
    author: { "@type": "Organization", name: "Platform Observability Fixture" },
    articleBody:
      "Server-rendered frameworks frequently ship readable HTML alongside megabytes of duplicated serialized JSON state inside __NEXT_DATA__ and JSON-LD blocks. Non-rendering HTTP crawlers extract the visible paragraphs while paying the byte overhead of script payloads.",
  };

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>CSS Gap Decorations — Hydration-Heavy SSR Fixture</title>
  <meta name="description" content="Server-rendered page with readable visible prose accompanied by heavy __NEXT_DATA__ and JSON-LD hydration state.">
  <meta name="robots" content="index, follow">
  <link rel="canonical" href="https://example.org/fixtures/hydration-heavy">
  <link rel="stylesheet" href="/fixtures/fixture.css">
  <script type="application/ld+json">${JSON.stringify(jsonLd)}</script>
</head>
<body data-fixture="hydration-heavy">
  <div id="__next">
    <main class="fx-shell">
      <header class="fx-header">
        <span class="fx-badge fx-badge-warn" id="hydration-status">SSR + Heavy Hydration JSON</span>
        <h1>CSS Gap Decorations (Hydration-Heavy SSR)</h1>
        <p class="fx-meta">Visible SSR prose plus duplicated __NEXT_DATA__ and JSON-LD state</p>
      </header>
      <article class="fx-article">
        <h2>Visible Server-Rendered Prose</h2>
        <p>
          This fixture delivers readable technical documentation directly inside the initial HTML
          document so non-rendering crawlers extract the core specification text without running
          JavaScript. The main article describes CSS Gap Decorations, column-rule and row-rule
          syntax, and layout compatibility across Grid and Flexbox containers.
        </p>
        <p>
          However, the same HTTP response also embeds a large JSON hydration graph in a
          __NEXT_DATA__ script block and repeats article metadata inside JSON-LD. As a result,
          serialized script state accounts for the majority of the raw HTML wire bytes even though
          only the visible DOM nodes appear in the rendered page.
        </p>
      </article>
    </main>
  </div>
  <script id="__NEXT_DATA__" type="application/json">${JSON.stringify(hydrationState)}</script>
  <script type="module" src="/fixtures/hydration-heavy.js"></script>
</body>
</html>`;
}

function renderEmptySpaFixtureHtml(): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Chrome Platform Status — Feature 5157805733183488</title>
  <meta name="description" content="Client-rendered application shell requiring JavaScript execution to populate feature documentation.">
  <meta name="robots" content="index, follow">
  <link rel="stylesheet" href="/fixtures/fixture.css">
</head>
<body data-fixture="empty-spa">
  <div id="root"></div>
  <noscript>Enable JavaScript to inspect Chrome Platform Status feature 5157805733183488.</noscript>
  <script type="module" src="/fixtures/empty-spa.js"></script>
</body>
</html>`;
}

function renderStreamingFalsifyFixtureHtml(): string {
  const flightChunks = [
    [
      1,
      '["$","article",null,{"children":[["$","h1",null,{"children":"Streaming SSR Feature Report: Declarative Partial Updates"}],["$","p",null,{"children":"React Server Components and streaming Suspense flush an initial empty #root mount while streaming out-of-order HTML inside hidden template elements and self.__next_f.push flight payloads."}]]}]',
    ],
    [
      2,
      '["$","section",null,{"id":"benchmarks","children":"Streaming HTML places complete specification prose in deferred template nodes before client reconciliation attaches it into the visible root container. Naive empty-mount regexes scan only for <div id=\\"root\\"></div> and misclassify this response as an empty client SPA shell."}]',
    ],
    [
      3,
      '["$","section",null,{"id":"crawler-variance","children":"Archival extractors diverge on streaming SSR markup: strict visible-DOM extractors ignore <template hidden> blocks and record zero words, whereas naive tag-stripping heuristics count JSON keys inside flight payloads as visible prose."}]',
    ],
    [
      4,
      '["$","section",null,{"id":"remediation","children":"Auditors must distinguish truly blank client shells from deferred streaming SSR responses by measuring visible body words, hidden template prose, and serialized flight payload bytes independently."}]',
    ],
  ];

  const nextDataSubset = {
    streaming: true,
    rootMount: "#root",
    boundaryId: "B:0",
    templateSlot: "S:0",
    chunks: flightChunks.length,
    note: "Non-executable JSON data block representing Next.js hydration metadata alongside self.__next_f.push flight records.",
  };

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Streaming SSR Falsification Fixture — Empty #root + Hidden Template + Flight State</title>
  <meta name="description" content="Reproduces the falsification case where streaming SSR pairs an empty #root mount with hidden template prose and React Flight payloads.">
  <meta name="robots" content="index, follow">
  <link rel="stylesheet" href="/fixtures/fixture.css">
</head>
<body data-fixture="streaming-falsify">
  <div id="root"></div>
  <template hidden id="S:0">
    <main class="fx-shell">
      <header class="fx-header">
        <span class="fx-badge fx-badge-info">Streaming SSR · Deferred &lt;template hidden&gt;</span>
        <h1>Streaming SSR &amp; RSC Flight Falsification Case</h1>
        <p class="fx-meta">Empty #root in wire HTML + deferred prose inside &lt;template hidden&gt; + Flight payload</p>
      </header>
      <article class="fx-article">
        <h2>Why Naive Empty-Mount Regexes Fail Here</h2>
        <p>
          This response intentionally ships a literal empty mount container in the initial document
          body alongside deferred server-rendered markup inside a hidden template node and
          serialized React Flight records. A regex that only checks for an empty root div classifies
          this page as a blank single-page application even though full prose arrived over HTTP
          before any client fetch occurred.
        </p>
        <h2>Why Naive Tag-Stripping Counters Also Fail</h2>
        <p>
          Conversely, a crude HTML tag stripper that fails to exclude script and template tags
          counts serialized JSON property keys and flight markers as readable body prose, inflating
          word counts and hiding the fact that strict visible-DOM crawlers receive zero body words
          until the browser executes the boundary swap routine.
        </p>
        <h2>Streaming-Aware Diagnostic Outcome</h2>
        <p>
          Separating direct visible body words from deferred template words and inline hydration
          bytes flags this pattern as Streaming/Deferred Ambiguous rather than conflating it with
          either pure static SSR or a genuinely empty client-fetched SPA shell.
        </p>
      </article>
    </main>
  </template>
  <script id="__NEXT_DATA__" type="application/json">${JSON.stringify(nextDataSubset)}</script>
  <script id="next-flight-payload" type="application/json" data-next-f="self.__next_f.push">${JSON.stringify({ format: "self.__next_f.push", chunks: flightChunks })}</script>
  <script type="module" src="/fixtures/streaming-falsify.js"></script>
</body>
</html>`;
}

export const FIXTURES: Record<FixtureId, FixtureDefinition> = {
  ssr: {
    id: "ssr",
    path: "/fixtures/ssr",
    label: "1. Pure SSR (chromestatuslite.com pattern)",
    shortLabel: "Pure SSR",
    expectedClassification: "SSR Content-Rich",
    summary:
      "Server-rendered technical specification with 0 scripts, 0 empty mounts, and full prose in the initial HTTP body.",
    headers: {
      "X-Robots-Tag": "index, follow",
      "Content-Usage": "train-ai=y, search=y",
    },
    renderHtml: renderSsrFixtureHtml,
  },
  "hydration-heavy": {
    id: "hydration-heavy",
    path: "/fixtures/hydration-heavy",
    label: "2. Hydration-Heavy SSR (__NEXT_DATA__ + JSON-LD)",
    shortLabel: "Hydration-Heavy",
    expectedClassification: "Hydration-Heavy RSC/JSON",
    summary:
      "Visible SSR prose readable without JS, accompanied by duplicated __NEXT_DATA__ and JSON-LD state dominating wire bytes.",
    headers: {
      "X-Robots-Tag": "index, follow",
      "Content-Usage": "train-ai=y, search=y",
    },
    renderHtml: renderHydrationHeavyFixtureHtml,
  },
  "empty-spa": {
    id: "empty-spa",
    path: "/fixtures/empty-spa",
    label: "3. Empty Client SPA Shell (chromestatus.com pattern)",
    shortLabel: "Empty SPA Shell",
    expectedClassification: "Empty Client SPA Shell",
    summary:
      "Literal empty <div id=\"root\"></div> with 0 visible wire words; executing JS in the preview iframe renders ~185 words.",
    headers: {
      "X-Robots-Tag": "index, follow",
      "Content-Usage": "train-ai=y, search=y",
    },
    renderHtml: renderEmptySpaFixtureHtml,
  },
  "streaming-falsify": {
    id: "streaming-falsify",
    path: "/fixtures/streaming-falsify",
    label: "4. Streaming SSR Falsification (#root + <template hidden> + Flight)",
    shortLabel: "Streaming Falsify",
    expectedClassification: "Streaming/Deferred Ambiguous",
    summary:
      "Reproduces the falsification signal: empty #root plus deferred <template hidden> SSR prose and React Flight payload.",
    headers: {
      "X-Robots-Tag": "index, follow",
      "Content-Usage": "train-ai=n, search=y",
    },
    renderHtml: renderStreamingFalsifyFixtureHtml,
  },
};

export function isFixtureId(value: string): value is FixtureId {
  return value in FIXTURES;
}
