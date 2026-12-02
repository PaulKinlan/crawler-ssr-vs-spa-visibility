import test from "node:test";
import assert from "node:assert/strict";
import { auditHtml, auditHtmlSync } from "../src/auditor.ts";
import { FIXTURES } from "../src/fixtures.ts";

test("all 4 built-in fixtures classify into their exact expected categories", async () => {
  for (const fixture of Object.values(FIXTURES)) {
    const report = await auditHtml(fixture.renderHtml(), {
      sourceLabel: fixture.path,
      httpHeaders: {
        xRobotsTag: fixture.headers["X-Robots-Tag"],
        contentUsage: fixture.headers["Content-Usage"],
      },
    });

    assert.equal(
      report.classification,
      fixture.expectedClassification,
      `Fixture ${fixture.id} classified as "${report.classification}" instead of "${fixture.expectedClassification}"`,
    );
  }
});

test("/fixtures/ssr has rich visible words, 0 scripts, 0 empty mounts, and no naive false positive", () => {
  const fx = FIXTURES.ssr;
  const report = auditHtmlSync(fx.renderHtml(), {
    httpHeaders: {
      xRobotsTag: fx.headers["X-Robots-Tag"],
      contentUsage: fx.headers["Content-Usage"],
    },
  });

  assert.equal(report.classification, "SSR Content-Rich");
  assert.ok(report.visibleWords >= 150, `Expected >=150 visible words, got ${report.visibleWords}`);
  assert.equal(report.scripts.totalCount, 0);
  assert.equal(report.hydration.totalHydrationBytes, 0);
  assert.equal(report.mounts.hasEmptyMount, false);
  assert.equal(report.detectorComparison.falsePositiveDetected, false);
  assert.equal(report.crawlerDirectives.blocksAiTraining, false);
});

test("/fixtures/hydration-heavy preserves visible SSR prose while quantifying __NEXT_DATA__ and JSON-LD bloat", () => {
  const fx = FIXTURES["hydration-heavy"];
  const report = auditHtmlSync(fx.renderHtml(), {
    httpHeaders: {
      xRobotsTag: fx.headers["X-Robots-Tag"],
      contentUsage: fx.headers["Content-Usage"],
    },
  });

  assert.equal(report.classification, "Hydration-Heavy RSC/JSON");
  assert.ok(report.visibleWords >= 90);
  assert.ok(report.hydration.nextDataBytes > 4000);
  assert.ok(report.hydration.jsonLdBytes > 500);
  assert.ok(report.hydration.totalHydrationBytes > 5000);
  assert.equal(report.mounts.hasEmptyMount, false);
});

test("/fixtures/empty-spa has 0 visible words in raw wire HTML and detects empty #root mount", () => {
  const fx = FIXTURES["empty-spa"];
  const report = auditHtmlSync(fx.renderHtml(), {
    httpHeaders: {
      xRobotsTag: fx.headers["X-Robots-Tag"],
      contentUsage: fx.headers["Content-Usage"],
    },
  });

  assert.equal(report.classification, "Empty Client SPA Shell");
  assert.equal(report.visibleWords, 0);
  assert.ok(report.noscriptWords >= 8);
  assert.equal(report.mounts.hasEmptyMount, true);
  assert.deepEqual(report.mounts.emptyMountMarkers, ["#root"]);
  assert.equal(report.scripts.externalCount, 1);
  assert.equal(report.detectorComparison.naiveEmptyMountVerdict, "EMPTY_SPA_SHELL");
});

test("/fixtures/streaming-falsify reproduces the naive empty-mount false positive while extracting deferred prose and Flight bytes", () => {
  const fx = FIXTURES["streaming-falsify"];
  const report = auditHtmlSync(fx.renderHtml(), {
    httpHeaders: {
      xRobotsTag: fx.headers["X-Robots-Tag"],
      contentUsage: fx.headers["Content-Usage"],
    },
  });

  assert.equal(report.classification, "Streaming/Deferred Ambiguous");
  assert.equal(report.visibleWords, 0);
  assert.ok(
    report.templateHiddenWords >= 120,
    `Expected >=120 deferred template words, got ${report.templateHiddenWords}`,
  );
  assert.ok(report.hydration.reactFlightBytes > 1000);
  assert.ok(report.hydration.nextDataBytes > 100);
  assert.equal(report.mounts.hasEmptyMount, true);
  assert.deepEqual(report.mounts.emptyMountMarkers, ["#root"]);
  assert.equal(report.detectorComparison.naiveEmptyMountVerdict, "EMPTY_SPA_SHELL");
  assert.equal(report.detectorComparison.falsePositiveDetected, true);
  assert.equal(report.crawlerDirectives.blocksAiTraining, true);
});

test("visible word counter excludes script, style, noscript, template, svg, head, comments, and [hidden]", () => {
  const html = `<!DOCTYPE html>
  <html>
    <head>
      <title>Head Title Words Should Not Count In Body</title>
      <style>body { color: red; /* style words */ }</style>
    </head>
    <body>
      <!-- html comment words should not count -->
      <svg><text>SVG label words ignored</text></svg>
      <noscript>Noscript fallback words ignored</noscript>
      <template><p>Template hidden words ignored from visible count</p></template>
      <div hidden><p>Hidden attribute words ignored from visible count</p></div>
      <script>const msg = "inline script words ignored";</script>
      <main><p>Exactly five visible body words.</p></main>
    </body>
  </html>`;

  const report = auditHtmlSync(html);
  assert.equal(report.visibleWords, 5);
  assert.equal(report.visibleTextPreview, "Exactly five visible body words.");
  assert.equal(report.noscriptWords, 4);
  assert.equal(report.templateHiddenWords, 14);
  assert.equal(report.scripts.inlineCount, 1);
  assert.ok(report.scripts.inlineBytes > 20);
});

test("detects real Next.js self.__next_f.push React Flight and Nuxt __NUXT__ hydration payloads", () => {
  const flightHtml = `<!DOCTYPE html>
  <html><head><title>App Router</title></head>
  <body>
    <div id="root"></div>
    <script>
      self.__next_f = self.__next_f || [];
      self.__next_f.push([1, "2:[\\"$\\",\\"article\\",null,{\\"children\\":\\"This real Next.js React Server Component flight stream embeds dozens of specification words directly inside self.__next_f.push script calls rather than plain body paragraphs so auditors must measure flight payload weight carefully.\\"}]"]);
      self.__next_f.push([1, "3:[\\"$\\",\\"p\\",null,{\\"children\\":\\"Second flight chunk repeating more visible article sentences, implementation milestones, standards references, and browser test metrics for client hydration reconciliation.\\"}]"]);
      self.__next_f.push([1, "4:[\\"$\\",\\"p\\",null,{\\"children\\":\\"Third flight chunk adding additional technical prose and documentation paragraphs to cross the streaming hydration threshold cleanly.\\"}]"]);
    </script>
  </body></html>`;

  const flightReport = auditHtmlSync(flightHtml);
  assert.equal(flightReport.classification, "Streaming/Deferred Ambiguous");
  assert.ok(flightReport.hydration.reactFlightBytes > 400);
  assert.equal(flightReport.hydration.reactFlightChunkCount, 3);
  assert.equal(flightReport.detectorComparison.falsePositiveDetected, true);

  const nuxtHtml = `<!DOCTYPE html>
  <html><body>
    <div id="__nuxt"><main><p>${"Server rendered prose word ".repeat(35)}</p></main></div>
    <script id="__NUXT_DATA__" type="application/json">${JSON.stringify({
      state: "payload ".repeat(400),
    })}</script>
  </body></html>`;

  const nuxtReport = auditHtmlSync(nuxtHtml);
  assert.equal(nuxtReport.classification, "Hydration-Heavy RSC/JSON");
  assert.ok(nuxtReport.hydration.nuxtDataBytes > 2500);
});

test("detects crawler directives from meta robots, X-Robots-Tag, and Content-Usage", () => {
  const html = `<!DOCTYPE html><html><head><meta name="robots" content="noindex, noai"></head><body><p>Short text</p></body></html>`;
  const report = auditHtmlSync(html, {
    httpHeaders: {
      xRobotsTag: "noai",
      contentUsage: "train-ai=n, search=y",
    },
  });
  assert.equal(report.crawlerDirectives.blocksAiTraining, true);
  assert.equal(report.crawlerDirectives.httpXRobotsTag, "noai");
  assert.equal(report.crawlerDirectives.httpContentUsage, "train-ai=n, search=y");
  assert.equal(report.crawlerDirectives.metaRobots, "noindex, noai");
});
