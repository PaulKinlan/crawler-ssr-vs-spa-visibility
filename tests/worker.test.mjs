import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { handleRequest } from "../src/worker.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

function createMockAssetsEnv() {
  return {
    ASSETS: {
      async fetch(request) {
        const url = new URL(request.url);
        const rel = url.pathname === "/" ? "/index.html" : url.pathname;
        const filePath = path.join(ROOT, "public", rel);
        if (!fs.existsSync(filePath)) {
          return new Response("Not found", { status: 404 });
        }
        const body = fs.readFileSync(filePath);
        const ext = path.extname(filePath);
        const contentType =
          ext === ".html"
            ? "text/html; charset=utf-8"
            : ext === ".css"
              ? "text/css; charset=utf-8"
              : ext === ".js"
                ? "text/javascript; charset=utf-8"
                : "application/octet-stream";
        return new Response(body, {
          status: 200,
          headers: { "Content-Type": contentType },
        });
      },
    },
  };
}

test("GET / and HEAD / serve strict CSP, frame-ancestors, no-cache, nosniff, and NO X-Frame-Options", async () => {
  const env = createMockAssetsEnv();

  for (const method of ["GET", "HEAD"]) {
    const resp = await handleRequest(
      new Request("https://crawler-ssr-vs-spa-visibility.kinlan-test.workers.dev/", {
        method,
      }),
      env,
    );
    assert.equal(resp.status, 200);
    assert.equal(resp.headers.get("Cache-Control"), "no-cache");
    assert.equal(resp.headers.get("X-Content-Type-Options"), "nosniff");
    assert.equal(resp.headers.get("X-Frame-Options"), null);
    const csp = resp.headers.get("Content-Security-Policy") || "";
    assert.match(
      csp,
      /frame-ancestors 'self' https:\/\/aifoc\.us https:\/\/\*\.aifoc\.us http:\/\/localhost:\* http:\/\/127\.0\.0\.1:\*/,
    );
    assert.match(csp, /script-src 'self'/);
    if (method === "HEAD") {
      assert.equal(await resp.text(), "");
    }
  }
});

test("all 4 live fixtures return HTTP 200 with strict CSP, no-cache, X-Robots-Tag, and Content-Usage", async () => {
  const env = createMockAssetsEnv();
  const paths = [
    "/fixtures/ssr",
    "/fixtures/hydration-heavy",
    "/fixtures/empty-spa",
    "/fixtures/streaming-falsify",
  ];

  for (const p of paths) {
    const resp = await handleRequest(
      new Request(`https://example.workers.dev${p}`),
      env,
    );
    assert.equal(resp.status, 200, `Fixture ${p} should return 200`);
    assert.equal(resp.headers.get("Cache-Control"), "no-cache");
    assert.equal(resp.headers.get("X-Frame-Options"), null);
    assert.equal(resp.headers.get("X-Content-Type-Options"), "nosniff");
    assert.ok(resp.headers.get("X-Robots-Tag"));
    assert.ok(resp.headers.get("Content-Usage"));
    assert.match(
      resp.headers.get("Content-Security-Policy") || "",
      /frame-ancestors 'self' https:\/\/aifoc\.us/,
    );
  }
});

test("API endpoints (/api/health, /api/fixtures, /api/audit-fixture, /api/analyze-html, /api/audit-url) work end-to-end", async () => {
  const env = createMockAssetsEnv();

  // /api/health
  const healthResp = await handleRequest(
    new Request("https://example.workers.dev/api/health"),
    env,
  );
  assert.equal(healthResp.status, 200);
  const health = await healthResp.json();
  assert.equal(health.ok, true);
  assert.equal(health.fixtures.length, 4);

  // /api/fixtures
  const listResp = await handleRequest(
    new Request("https://example.workers.dev/api/fixtures"),
    env,
  );
  assert.equal(listResp.status, 200);
  const listData = await listResp.json();
  assert.equal(listData.ok, true);
  assert.equal(listData.fixtures.length, 4);

  // /api/audit-fixture
  const fxResp = await handleRequest(
    new Request("https://example.workers.dev/api/audit-fixture", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fixture: "streaming-falsify", userAgent: "claudebot" }),
    }),
    env,
  );
  assert.equal(fxResp.status, 200);
  const fxData = await fxResp.json();
  assert.equal(fxData.ok, true);
  assert.equal(fxData.report.classification, "Streaming/Deferred Ambiguous");
  assert.equal(fxData.report.detectorComparison.falsePositiveDetected, true);

  // /api/analyze-html
  const htmlResp = await handleRequest(
    new Request("https://example.workers.dev/api/analyze-html", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        html: "<!DOCTYPE html><html><body><div id='app'></div><script src='/bundle.js'></script></body></html>",
        headers: { "content-usage": "train-ai=n" },
      }),
    }),
    env,
  );
  assert.equal(htmlResp.status, 200);
  const htmlData = await htmlResp.json();
  assert.equal(htmlData.ok, true);
  assert.equal(htmlData.report.classification, "Empty Client SPA Shell");
  assert.equal(htmlData.report.crawlerDirectives.blocksAiTraining, true);

  // /api/audit-url SSRF block
  const ssrfResp = await handleRequest(
    new Request("https://example.workers.dev/api/audit-url", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: "https://169.254.169.254/latest/meta-data/" }),
    }),
    env,
  );
  assert.equal(ssrfResp.status, 403);
  const ssrfData = await ssrfResp.json();
  assert.equal(ssrfData.ok, false);
  assert.equal(ssrfData.code, "SSRF_LINK_LOCAL_METADATA");

  // /api/audit-url redirect hop SSRF block
  const redirectSsrfResp = await handleRequest(
    new Request("https://example.workers.dev/api/audit-url", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: "https://public.example.org/redirect" }),
    }),
    env,
    {
      fetchImpl: async () =>
        new Response(null, {
          status: 302,
          headers: { Location: "https://127.0.0.1/secret" },
        }),
    },
  );
  assert.equal(redirectSsrfResp.status, 403);

  // Wrong method returns 405 with Allow
  const badMethod = await handleRequest(
    new Request("https://example.workers.dev/api/analyze-html", { method: "GET" }),
    env,
  );
  assert.equal(badMethod.status, 405);
  assert.equal(badMethod.headers.get("Allow"), "POST");
});

test("hygiene: zero forbidden DOM sinks, inline scripts, on*= handlers, SVG <text>, airlock-proxy, or anthropomorphism", () => {
  const filesToScan = [
    "src/worker.ts",
    "src/ssrf.ts",
    "src/auditor.ts",
    "src/fixtures.ts",
    "public/index.html",
    "public/styles.css",
    "public/app.js",
    "public/fixtures/fixture.css",
    "public/fixtures/empty-spa.js",
    "public/fixtures/hydration-heavy.js",
    "public/fixtures/streaming-falsify.js",
    "README.md",
  ];

  const forbiddenDomSinks = [
    /\binnerHTML\b/,
    /\bouterHTML\b/,
    /\binsertAdjacentHTML\b/,
    /\bsetHTMLUnsafe\b/,
    /\bdocument\.write\b/,
    /\beval\s*\(/,
    /\bnew\s+Function\b/,
  ];

  const anthropomorphicWords =
    /\b(thinks|believes|knows|understands|wants|learns|remembers|brain)\b/i;

  for (const relPath of filesToScan) {
    const content = fs.readFileSync(path.join(ROOT, relPath), "utf8");
    for (const sinkRe of forbiddenDomSinks) {
      assert.equal(
        sinkRe.test(content),
        false,
        `Forbidden DOM/code sink ${sinkRe} found in ${relPath}`,
      );
    }
    assert.equal(
      anthropomorphicWords.test(content),
      false,
      `Anthropomorphic word matched in ${relPath}: ${content.match(anthropomorphicWords)?.[0]}`,
    );
  }

  // Check public/index.html specifically for zero inline <script>, zero on*=, zero <svg><text>, and rel="noopener noreferrer"
  const indexHtml = fs.readFileSync(path.join(ROOT, "public/index.html"), "utf8");
  const scriptTags = indexHtml.match(/<script\b[^>]*>/gi) || [];
  for (const tag of scriptTags) {
    assert.match(tag, /\bsrc=/i, `Inline <script> tag found in public/index.html: ${tag}`);
  }
  assert.equal(/\son[a-z]+\s*=/i.test(indexHtml), false, "Inline on*= attribute found in public/index.html");
  assert.equal(/<svg\b[\s\S]*?<text\b/i.test(indexHtml), false, "Found <text> inside <svg> in public/index.html");

  const blankLinks = indexHtml.match(/<a\b[^>]*target=["']_blank["'][^>]*>/gi) || [];
  assert.ok(blankLinks.length > 0, "Expected external links with target=_blank");
  for (const link of blankLinks) {
    assert.match(
      link,
      /rel=["']noopener noreferrer["']/i,
      `External link missing rel="noopener noreferrer": ${link}`,
    );
  }

  // Verify package-lock.json has zero airlock-proxy
  const lockfile = fs.readFileSync(path.join(ROOT, "package-lock.json"), "utf8");
  assert.equal(lockfile.includes("airlock-proxy"), false, "Found airlock-proxy in package-lock.json");
});
