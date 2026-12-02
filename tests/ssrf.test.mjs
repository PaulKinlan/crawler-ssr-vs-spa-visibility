import test from "node:test";
import assert from "node:assert/strict";
import {
  validatePublicHttpsUrl,
  safeFetchPublicHtml,
  resolveUserAgent,
} from "../src/ssrf.ts";

test("validatePublicHttpsUrl accepts valid public HTTPS domains", () => {
  const validUrls = [
    "https://chromestatuslite.com/",
    "https://aifoc.us/influencing-model-output-with-urls/",
    "https://example.com:443/docs?a=1",
    "https://sub.domain.example.org/path",
  ];
  for (const url of validUrls) {
    const res = validatePublicHttpsUrl(url);
    assert.equal(res.ok, true, `Expected valid URL to pass: ${url}`);
  }
});

test("validatePublicHttpsUrl blocks non-HTTPS schemes, credentials, and non-443 ports", () => {
  const blocked = [
    "http://example.com/",
    "file:///etc/passwd",
    "ftp://example.com/file",
    "javascript:alert(1)",
    "data:text/html,<h1>hi</h1>",
    "https://user:pass@example.com/",
    "https://example.com:8443/",
    "https://example.com:80/",
    "",
    "not-a-url",
  ];
  for (const url of blocked) {
    const res = validatePublicHttpsUrl(url);
    assert.equal(res.ok, false, `Expected blocked URL: ${url}`);
  }
});

test("validatePublicHttpsUrl blocks RFC1918, loopback, CGNAT, link-local, metadata, and IPv6 literals", () => {
  const blocked = [
    "https://127.0.0.1/",
    "https://127.255.0.1/",
    "https://localhost/",
    "https://api.localhost/",
    "https://0.0.0.0/",
    "https://10.0.0.1/",
    "https://10.255.255.254/",
    "https://172.16.0.1/",
    "https://172.31.255.254/",
    "https://192.168.1.1/",
    "https://100.64.0.1/",
    "https://100.127.255.254/",
    "https://169.254.169.254/latest/meta-data/",
    "https://metadata.google.internal/computeMetadata/v1/",
    "https://service.internal/",
    "https://printer.local/",
    "https://intranet/",
    "https://[::1]/",
    "https://[::]/",
    "https://[::ffff:127.0.0.1]/",
    "https://[::ffff:7f00:1]/",
    "https://[::ffff:169.254.169.254]/",
    "https://[::ffff:a9fe:a9fe]/",
    "https://[fc00::1]/",
    "https://[fd12:3456::1]/",
    "https://[fe80::1]/",
    "https://[ff02::1]/",
    "https://[2606:4700:4700::1111]/",
    "https://8.8.8.8/",
    "https://1.1.1.1/",
    "https://0x7f000001/",
    "https://2130706433/",
  ];

  for (const url of blocked) {
    const res = validatePublicHttpsUrl(url);
    assert.equal(res.ok, false, `Expected SSRF block for ${url}`);
  }
});

test("safeFetchPublicHtml blocks unsafe redirect hops via manual redirect handling", async () => {
  const unsafeTargets = [
    "http://169.254.169.254/latest/meta-data/",
    "https://127.0.0.1/admin",
    "https://10.0.0.5/secret",
    "https://[::1]/internal",
    "http://public.example.com/downgrade",
  ];

  for (const badHop of unsafeTargets) {
    let calls = 0;
    const mockFetch = async (_input, init) => {
      calls += 1;
      assert.equal(init?.redirect, "manual");
      return new Response(null, {
        status: 302,
        headers: { Location: badHop },
      });
    };

    const result = await safeFetchPublicHtml("https://public.example.com/start", {
      fetchImpl: mockFetch,
    });
    assert.equal(result.ok, false, `Expected redirect block for ${badHop}`);
    assert.equal(result.status, 403);
    assert.equal(calls, 1, "Must stop before fetching blocked hop");
    assert.equal(result.redirectChain.length, 1);
    assert.equal(result.redirectChain[0].to, badHop);
  }
});

test("safeFetchPublicHtml follows safe public HTTPS redirects and enforces redirect limit", async () => {
  let step = 0;
  const okFetch = async (input) => {
    step += 1;
    if (String(input) === "https://start.example.com/") {
      return new Response(null, {
        status: 301,
        headers: { Location: "https://dest.example.com/article" },
      });
    }
    return new Response("<html><body><p>Hello SSR world</p></body></html>", {
      status: 200,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "X-Robots-Tag": "index, follow",
        "Content-Usage": "train-ai=y",
      },
    });
  };

  const okRes = await safeFetchPublicHtml("https://start.example.com/", {
    fetchImpl: okFetch,
  });
  assert.equal(okRes.ok, true);
  if (okRes.ok) {
    assert.equal(step, 2);
    assert.equal(okRes.finalUrl, "https://dest.example.com/article");
    assert.equal(okRes.redirectChain.length, 1);
    assert.equal(okRes.headers.xRobotsTag, "index, follow");
    assert.equal(okRes.headers.contentUsage, "train-ai=y");
  }

  // Loop exceeding maxRedirects
  const loopFetch = async () =>
    new Response(null, {
      status: 302,
      headers: { Location: "https://loop.example.com/next" },
    });
  const loopRes = await safeFetchPublicHtml("https://loop.example.com/start", {
    maxRedirects: 2,
    fetchImpl: loopFetch,
  });
  assert.equal(loopRes.ok, false);
  if (!loopRes.ok) {
    assert.equal(loopRes.code, "TOO_MANY_REDIRECTS");
  }
});

test("safeFetchPublicHtml rejects non-HTML content types and caps byte reads", async () => {
  const nonHtmlFetch = async () =>
    new Response('{"json":true}', {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  const nonHtmlRes = await safeFetchPublicHtml("https://api.example.com/data", {
    fetchImpl: nonHtmlFetch,
  });
  assert.equal(nonHtmlRes.ok, false);
  if (!nonHtmlRes.ok) {
    assert.equal(nonHtmlRes.status, 415);
    assert.equal(nonHtmlRes.code, "NON_HTML_RESPONSE");
  }

  const hugeBody = `<html><body>${"word ".repeat(2000)}</body></html>`;
  const bigFetch = async () =>
    new Response(hugeBody, {
      status: 200,
      headers: { "Content-Type": "text/html" },
    });
  const cappedRes = await safeFetchPublicHtml("https://big.example.com/", {
    maxBytes: 256,
    fetchImpl: bigFetch,
  });
  assert.equal(cappedRes.ok, true);
  if (cappedRes.ok) {
    assert.equal(cappedRes.truncated, true);
    assert.equal(cappedRes.rawBytes, 256);
  }
});

test("resolveUserAgent defaults to ClaudeBot and resolves known crawler presets", () => {
  assert.equal(resolveUserAgent().id, "claudebot");
  assert.equal(resolveUserAgent("gptbot").id, "gptbot");
  assert.equal(resolveUserAgent("ccbot").id, "ccbot");
  assert.equal(resolveUserAgent("unknown").id, "claudebot");
});
