import { auditHtml, utf8Bytes } from "./auditor.ts";
import {
  EMPIRICAL_BASELINE,
  FIXTURES,
  isFixtureId,
  type FixtureId,
} from "./fixtures.ts";
import {
  CRAWLER_USER_AGENTS,
  resolveUserAgent,
  safeFetchPublicHtml,
} from "./ssrf.ts";

const WORKBENCH_CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "font-src 'self'",
  "img-src 'self' data:",
  "connect-src 'self'",
  "frame-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'self' https://aifoc.us https://*.aifoc.us http://localhost:* http://127.0.0.1:*",
].join("; ");

const FIXTURE_CSP = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data:",
  "connect-src 'none'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'self' https://aifoc.us https://*.aifoc.us http://localhost:* http://127.0.0.1:*",
].join("; ");

const MAX_SMALL_JSON_BYTES = 16 * 1024;
const MAX_ANALYZE_HTML_BYTES = 512 * 1024;
const MAX_RAW_EXCERPT_CHARS = 12_000;

export interface WorkerRuntimeOptions {
  fetchImpl?: typeof fetch;
}

function applySecurityHeaders(
  headers: Headers,
  cspHeader: string | null = null,
): void {
  headers.delete("X-Frame-Options");
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Referrer-Policy", "no-referrer");
  headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  if (cspHeader) {
    headers.set("Content-Security-Policy", cspHeader);
  }
}

function jsonResponse(
  body: unknown,
  status: number,
  extraHeaders: Record<string, string> = {},
  method = "GET",
): Response {
  const headers = new Headers({
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    ...extraHeaders,
  });
  applySecurityHeaders(headers, null);
  const serialized = method === "HEAD" ? null : JSON.stringify(body, null, 2);
  return new Response(serialized, { status, headers });
}

async function readBoundedJson(
  request: Request,
  maxBytes: number,
): Promise<
  | { ok: true; data: Record<string, unknown> }
  | { ok: false; status: number; error: string }
> {
  const declaredLen = request.headers.get("Content-Length");
  if (declaredLen) {
    const num = Number(declaredLen);
    if (Number.isFinite(num) && num > maxBytes) {
      return {
        ok: false,
        status: 413,
        error: `Request body exceeds maximum size of ${maxBytes} bytes`,
      };
    }
  }

  const rawBytes = new Uint8Array(await request.arrayBuffer());
  if (rawBytes.byteLength > maxBytes) {
    return {
      ok: false,
      status: 413,
      error: `Request body exceeds maximum size of ${maxBytes} bytes`,
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(new TextDecoder().decode(rawBytes));
  } catch {
    return {
      ok: false,
      status: 400,
      error: "Request body must be valid JSON",
    };
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return {
      ok: false,
      status: 400,
      error: "Request body must be a JSON object",
    };
  }

  return { ok: true, data: parsed as Record<string, unknown> };
}

function excerptHtml(html: string): { text: string; truncated: boolean } {
  if (html.length <= MAX_RAW_EXCERPT_CHARS) {
    return { text: html, truncated: false };
  }
  return {
    text: `${html.slice(0, MAX_RAW_EXCERPT_CHARS)}\n<!-- truncated at ${MAX_RAW_EXCERPT_CHARS} characters -->`,
    truncated: true,
  };
}

function serveFixtureResponse(
  fixtureId: FixtureId,
  method: string,
): Response {
  const fixture = FIXTURES[fixtureId];
  const html = fixture.renderHtml();
  const headers = new Headers({
    "Content-Type": "text/html; charset=utf-8",
    "Cache-Control": "no-cache",
    "X-Robots-Tag": fixture.headers["X-Robots-Tag"],
    "Content-Usage": fixture.headers["Content-Usage"],
    "X-Lab-Fixture": fixture.id,
  });
  applySecurityHeaders(headers, FIXTURE_CSP);
  return new Response(method === "HEAD" ? null : html, {
    status: 200,
    headers,
  });
}

async function handleAuditFixture(request: Request, origin: string): Promise<Response> {
  if (request.method !== "POST") {
    return jsonResponse(
      { ok: false, error: "Method not allowed; use POST /api/audit-fixture" },
      405,
      { Allow: "POST" },
    );
  }

  const parsed = await readBoundedJson(request, MAX_SMALL_JSON_BYTES);
  if (!parsed.ok) {
    return jsonResponse({ ok: false, error: parsed.error }, parsed.status);
  }

  const rawFixture =
    typeof parsed.data.fixture === "string" ? parsed.data.fixture.trim() : "";
  if (!isFixtureId(rawFixture)) {
    return jsonResponse(
      {
        ok: false,
        error: `Unknown fixture "${rawFixture}". Valid fixtures: ${Object.keys(FIXTURES).join(", ")}`,
      },
      400,
    );
  }

  const uaPreset = resolveUserAgent(
    typeof parsed.data.userAgent === "string"
      ? parsed.data.userAgent
      : undefined,
  );
  const fixture = FIXTURES[rawFixture];
  const html = fixture.renderHtml();
  const report = await auditHtml(html, {
    sourceLabel: `${origin}${fixture.path}`,
    httpHeaders: {
      xRobotsTag: fixture.headers["X-Robots-Tag"],
      contentUsage: fixture.headers["Content-Usage"],
    },
  });

  const excerpt = excerptHtml(html);

  return jsonResponse(
    {
      ok: true,
      mode: "fixture",
      fixture: {
        id: fixture.id,
        path: fixture.path,
        label: fixture.label,
        summary: fixture.summary,
        frameUrl: fixture.path,
      },
      fetchMeta: {
        requestedUrl: `${origin}${fixture.path}`,
        finalUrl: `${origin}${fixture.path}`,
        httpStatus: 200,
        contentType: "text/html; charset=utf-8",
        userAgentId: uaPreset.id,
        userAgentLabel: uaPreset.label,
        userAgentHeader: uaPreset.userAgent,
        truncated: false,
        redirectChain: [],
        headers: {
          xRobotsTag: fixture.headers["X-Robots-Tag"],
          contentUsage: fixture.headers["Content-Usage"],
          cacheControl: "no-cache",
        },
      },
      rawHtmlExcerpt: excerpt.text,
      rawHtmlExcerptTruncated: excerpt.truncated,
      report,
    },
    200,
  );
}

async function handleAuditUrl(
  request: Request,
  options: WorkerRuntimeOptions,
): Promise<Response> {
  if (request.method !== "POST") {
    return jsonResponse(
      { ok: false, error: "Method not allowed; use POST /api/audit-url" },
      405,
      { Allow: "POST" },
    );
  }

  const parsed = await readBoundedJson(request, MAX_SMALL_JSON_BYTES);
  if (!parsed.ok) {
    return jsonResponse({ ok: false, error: parsed.error }, parsed.status);
  }

  const targetUrl =
    typeof parsed.data.url === "string" ? parsed.data.url.trim() : "";
  if (!targetUrl) {
    return jsonResponse(
      { ok: false, code: "INVALID_URL", error: "Missing required field: url" },
      400,
    );
  }

  const uaPreset = resolveUserAgent(
    typeof parsed.data.userAgent === "string"
      ? parsed.data.userAgent
      : undefined,
  );

  const fetched = await safeFetchPublicHtml(targetUrl, {
    userAgent: uaPreset.userAgent,
    fetchImpl: options.fetchImpl,
  });

  if (!fetched.ok) {
    return jsonResponse(
      {
        ok: false,
        code: fetched.code,
        error: fetched.reason,
        blockedUrl: fetched.blockedUrl ?? targetUrl,
        redirectChain: fetched.redirectChain,
      },
      fetched.status,
    );
  }

  const report = await auditHtml(fetched.html, {
    sourceLabel: fetched.finalUrl,
    httpHeaders: {
      xRobotsTag: fetched.headers.xRobotsTag,
      contentUsage: fetched.headers.contentUsage,
    },
  });

  const excerpt = excerptHtml(fetched.html);

  return jsonResponse(
    {
      ok: true,
      mode: "remote-url",
      fetchMeta: {
        requestedUrl: fetched.requestedUrl,
        finalUrl: fetched.finalUrl,
        httpStatus: fetched.status,
        contentType: fetched.contentType,
        userAgentId: uaPreset.id,
        userAgentLabel: uaPreset.label,
        userAgentHeader: uaPreset.userAgent,
        rawBytesFetched: fetched.rawBytes,
        truncated: fetched.truncated,
        elapsedMs: fetched.elapsedMs,
        redirectChain: fetched.redirectChain,
        headers: fetched.headers,
      },
      rawHtmlExcerpt: excerpt.text,
      rawHtmlExcerptTruncated: excerpt.truncated,
      report,
    },
    200,
  );
}

async function handleAnalyzeHtml(request: Request): Promise<Response> {
  if (request.method !== "POST") {
    return jsonResponse(
      { ok: false, error: "Method not allowed; use POST /api/analyze-html" },
      405,
      { Allow: "POST" },
    );
  }

  const parsed = await readBoundedJson(request, MAX_ANALYZE_HTML_BYTES + 8192);
  if (!parsed.ok) {
    return jsonResponse({ ok: false, error: parsed.error }, parsed.status);
  }

  const html = typeof parsed.data.html === "string" ? parsed.data.html : "";
  if (!html.trim()) {
    return jsonResponse(
      { ok: false, error: "Missing non-empty field: html" },
      400,
    );
  }

  if (utf8Bytes(html) > MAX_ANALYZE_HTML_BYTES) {
    return jsonResponse(
      {
        ok: false,
        error: `HTML input exceeds maximum size of ${MAX_ANALYZE_HTML_BYTES} bytes`,
      },
      413,
    );
  }

  const sourceLabel =
    typeof parsed.data.sourceLabel === "string" &&
    parsed.data.sourceLabel.trim()
      ? parsed.data.sourceLabel.trim().slice(0, 140)
      : "pasted-html";

  const rawHeaders =
    parsed.data.headers &&
    typeof parsed.data.headers === "object" &&
    !Array.isArray(parsed.data.headers)
      ? (parsed.data.headers as Record<string, unknown>)
      : {};

  const xRobotsTag =
    typeof rawHeaders["x-robots-tag"] === "string"
      ? rawHeaders["x-robots-tag"].slice(0, 160)
      : null;
  const contentUsage =
    typeof rawHeaders["content-usage"] === "string"
      ? rawHeaders["content-usage"].slice(0, 160)
      : null;

  const report = await auditHtml(html, {
    sourceLabel,
    httpHeaders: { xRobotsTag, contentUsage },
  });

  const excerpt = excerptHtml(html);

  return jsonResponse(
    {
      ok: true,
      mode: "pasted-html",
      rawHtmlExcerpt: excerpt.text,
      rawHtmlExcerptTruncated: excerpt.truncated,
      report,
    },
    200,
  );
}

export async function handleRequest(
  request: Request,
  env: { ASSETS?: { fetch: typeof fetch } },
  options: WorkerRuntimeOptions = {},
): Promise<Response> {
  try {
    const url = new URL(request.url);
    const { pathname } = url;

    if (pathname === "/" || pathname === "/index.html") {
      if (request.method !== "GET" && request.method !== "HEAD") {
        return jsonResponse(
          { ok: false, error: "Method not allowed" },
          405,
          { Allow: "GET, HEAD" },
        );
      }
      if (!env.ASSETS) {
        return jsonResponse({ ok: false, error: "ASSETS binding unavailable" }, 500);
      }
      const assetRequest = new Request(
        new URL("/index.html", url.origin).toString(),
        {
          method: request.method,
          headers: request.headers,
        },
      );
      const assetResponse = await env.ASSETS.fetch(assetRequest);
      const headers = new Headers(assetResponse.headers);
      headers.set("Cache-Control", "no-cache");
      applySecurityHeaders(headers, WORKBENCH_CSP);
      return new Response(
        request.method === "HEAD" ? null : assetResponse.body,
        {
          status: assetResponse.status,
          statusText: assetResponse.statusText,
          headers,
        },
      );
    }

    if (pathname.startsWith("/fixtures/")) {
      const slug = pathname.slice("/fixtures/".length);
      if (isFixtureId(slug)) {
        if (request.method !== "GET" && request.method !== "HEAD") {
          return jsonResponse(
            { ok: false, error: "Method not allowed" },
            405,
            { Allow: "GET, HEAD" },
          );
        }
        return serveFixtureResponse(slug, request.method);
      }
    }

    if (pathname === "/api/health") {
      if (request.method !== "GET" && request.method !== "HEAD") {
        return jsonResponse(
          { ok: false, error: "Method not allowed" },
          405,
          { Allow: "GET, HEAD" },
        );
      }
      return jsonResponse(
        {
          ok: true,
          service: "crawler-ssr-vs-spa-visibility",
          parser: typeof HTMLRewriter === "function" ? "HTMLRewriter" : "fallback-parser",
          fixtures: Object.keys(FIXTURES),
          timestamp: new Date().toISOString(),
        },
        200,
        {},
        request.method,
      );
    }

    if (pathname === "/api/fixtures") {
      if (request.method !== "GET" && request.method !== "HEAD") {
        return jsonResponse(
          { ok: false, error: "Method not allowed" },
          405,
          { Allow: "GET, HEAD" },
        );
      }
      return jsonResponse(
        {
          ok: true,
          baseline: EMPIRICAL_BASELINE,
          userAgents: Object.values(CRAWLER_USER_AGENTS),
          fixtures: Object.values(FIXTURES).map((f) => ({
            id: f.id,
            path: f.path,
            label: f.label,
            shortLabel: f.shortLabel,
            expectedClassification: f.expectedClassification,
            summary: f.summary,
            headers: f.headers,
          })),
        },
        200,
        {},
        request.method,
      );
    }

    if (pathname === "/api/audit-fixture") {
      return await handleAuditFixture(request, url.origin);
    }

    if (pathname === "/api/audit-url") {
      return await handleAuditUrl(request, options);
    }

    if (pathname === "/api/analyze-html") {
      return await handleAnalyzeHtml(request);
    }

    if (pathname.startsWith("/api/")) {
      return jsonResponse(
        { ok: false, error: "Unknown API endpoint", path: pathname },
        404,
        {},
        request.method,
      );
    }

    if (!env.ASSETS) {
      return jsonResponse({ ok: false, error: "Not found" }, 404);
    }

    const assetResponse = await env.ASSETS.fetch(request);
    const headers = new Headers(assetResponse.headers);
    applySecurityHeaders(headers, null);
    headers.set("Cache-Control", "no-cache");
    return new Response(
      request.method === "HEAD" ? null : assetResponse.body,
      {
        status: assetResponse.status,
        statusText: assetResponse.statusText,
        headers,
      },
    );
  } catch (error) {
    console.error(
      JSON.stringify({
        message: "unhandled worker error",
        error: error instanceof Error ? error.message : String(error),
      }),
    );
    return jsonResponse({ ok: false, error: "Internal server error" }, 500);
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    return handleRequest(request, env);
  },
} satisfies ExportedHandler<Env>;
