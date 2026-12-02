export type CrawlerAgentId =
  | "claudebot"
  | "gptbot"
  | "ccbot"
  | "googlebot"
  | "browser";

export interface CrawlerAgentPreset {
  id: CrawlerAgentId;
  label: string;
  userAgent: string;
  executesJs: string;
  note: string;
}

export const CRAWLER_USER_AGENTS: Record<CrawlerAgentId, CrawlerAgentPreset> = {
  claudebot: {
    id: "claudebot",
    label: "ClaudeBot (Training)",
    userAgent:
      "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; ClaudeBot/1.0; +claudebot@anthropic.com)",
    executesJs: "No (verified traces fetch JS without executing)",
    note: "Anthropic training crawler. Fetches HTML and sub-resources without JS execution.",
  },
  gptbot: {
    id: "gptbot",
    label: "GPTBot (Training)",
    userAgent:
      "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; GPTBot/1.2; +https://openai.com/gptbot)",
    executesJs: "No (verified traces parse CSS, do not run JS)",
    note: "OpenAI training crawler. Downloads assets without executing client scripts.",
  },
  ccbot: {
    id: "ccbot",
    label: "CCBot (Common Crawl)",
    userAgent: "CCBot/2.0 (https://commoncrawl.org/faq/)",
    executesJs: "No (raw HTTP HTML capture only)",
    note: "Common Crawl archival crawler used across open web training datasets.",
  },
  googlebot: {
    id: "googlebot",
    label: "Googlebot (First-Pass Fetch)",
    userAgent:
      "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
    executesJs: "Deferred second-pass Chromium rendering (first pass is raw HTML)",
    note: "Simulates the initial HTTP HTML fetch before any headless rendering queue.",
  },
  browser: {
    id: "browser",
    label: "Chrome Desktop UA (Raw HTTP)",
    userAgent:
      "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/136.0.0.0 Safari/537.36",
    executesJs: "No (this auditor never runs JS; compares UA cloaking)",
    note: "Tests whether an origin serves different raw HTML to browser User-Agents vs. crawlers.",
  },
};

export function resolveUserAgent(agentId?: string): CrawlerAgentPreset {
  if (agentId && agentId in CRAWLER_USER_AGENTS) {
    return CRAWLER_USER_AGENTS[agentId as CrawlerAgentId];
  }
  return CRAWLER_USER_AGENTS.claudebot;
}

export type UrlValidationResult =
  | { ok: true; url: URL }
  | { ok: false; code: string; reason: string };

const BLOCKED_HOSTNAMES = new Set([
  "localhost",
  "localhost.localdomain",
  "ip6-localhost",
  "ip6-loopback",
  "metadata",
  "metadata.google.internal",
  "metadata.goog",
  "instance-data",
  "kubernetes.default.svc",
]);

const BLOCKED_SUFFIXES = [
  ".localhost",
  ".local",
  ".internal",
  ".home.arpa",
  ".arpa",
  ".localdomain",
  ".lan",
  ".corp",
  ".intranet",
];

function parseIpv4Quad(hostname: string): number[] | null {
  const parts = hostname.split(".");
  if (parts.length !== 4) return null;
  const octets: number[] = [];
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const n = Number(part);
    if (!Number.isInteger(n) || n < 0 || n > 255) return null;
    octets.push(n);
  }
  return octets;
}

function classifyBlockedIpv4(
  octets: number[],
): { code: string; reason: string } | null {
  const [a, b, c] = octets;
  if (a === 0) {
    return {
      code: "SSRF_RESERVED_IPV4",
      reason: "Blocked 0.0.0.0/8 current-network IPv4 address",
    };
  }
  if (a === 10) {
    return {
      code: "SSRF_PRIVATE_RFC1918",
      reason: "Blocked 10.0.0.0/8 RFC1918 private network address",
    };
  }
  if (a === 100 && b >= 64 && b <= 127) {
    return {
      code: "SSRF_CGNAT",
      reason: "Blocked 100.64.0.0/10 shared CGNAT address (RFC 6598)",
    };
  }
  if (a === 127) {
    return {
      code: "SSRF_LOOPBACK",
      reason: "Blocked 127.0.0.0/8 loopback address",
    };
  }
  if (a === 169 && b === 254) {
    return {
      code: "SSRF_LINK_LOCAL_METADATA",
      reason: "Blocked 169.254.0.0/16 link-local / cloud metadata endpoint",
    };
  }
  if (a === 172 && b >= 16 && b <= 31) {
    return {
      code: "SSRF_PRIVATE_RFC1918",
      reason: "Blocked 172.16.0.0/12 RFC1918 private network address",
    };
  }
  if (a === 192 && b === 0 && c === 0) {
    return {
      code: "SSRF_RESERVED_IPV4",
      reason: "Blocked 192.0.0.0/24 IETF protocol assignments range",
    };
  }
  if (a === 192 && b === 0 && c === 2) {
    return {
      code: "SSRF_DOCUMENTATION",
      reason: "Blocked 192.0.2.0/24 TEST-NET-1 documentation range",
    };
  }
  if (a === 192 && b === 88 && c === 99) {
    return {
      code: "SSRF_RESERVED_IPV4",
      reason: "Blocked 192.88.99.0/24 6to4 relay range",
    };
  }
  if (a === 192 && b === 168) {
    return {
      code: "SSRF_PRIVATE_RFC1918",
      reason: "Blocked 192.168.0.0/16 RFC1918 private network address",
    };
  }
  if (a === 198 && (b === 18 || b === 19)) {
    return {
      code: "SSRF_RESERVED_IPV4",
      reason: "Blocked 198.18.0.0/15 benchmarking range",
    };
  }
  if (a === 198 && b === 51 && c === 100) {
    return {
      code: "SSRF_DOCUMENTATION",
      reason: "Blocked 198.51.100.0/24 TEST-NET-2 documentation range",
    };
  }
  if (a === 203 && b === 0 && c === 113) {
    return {
      code: "SSRF_DOCUMENTATION",
      reason: "Blocked 203.0.113.0/24 TEST-NET-3 documentation range",
    };
  }
  if (a >= 224) {
    return {
      code: "SSRF_MULTICAST_RESERVED",
      reason: "Blocked multicast or reserved IPv4 range (224.0.0.0/3)",
    };
  }
  return null;
}

function decodeIpv4MappedHex(hiHex: string, loHex: string): number[] | null {
  const hi = Number.parseInt(hiHex, 16);
  const lo = Number.parseInt(loHex, 16);
  if (!Number.isInteger(hi) || !Number.isInteger(lo)) return null;
  if (hi < 0 || hi > 0xffff || lo < 0 || lo > 0xffff) return null;
  return [(hi >> 8) & 0xff, hi & 0xff, (lo >> 8) & 0xff, lo & 0xff];
}

function classifyBlockedIpv6(
  rawHost: string,
): { code: string; reason: string } | null {
  const host = rawHost.replace(/^\[|\]$/g, "").toLowerCase();
  if (!host.includes(":")) return null;

  if (
    host === "::" ||
    host === "::1" ||
    /^(?:0{1,4}:){7}0{0,3}[01]$/.test(host)
  ) {
    return {
      code: "SSRF_IPV6_LOOPBACK",
      reason: "Blocked IPv6 loopback or unspecified address (:: / ::1)",
    };
  }

  const v4Dotted = host.match(/::ffff:(\d+\.\d+\.\d+\.\d+)$/i);
  if (v4Dotted) {
    const octets = parseIpv4Quad(v4Dotted[1]);
    if (octets) {
      const blocked = classifyBlockedIpv4(octets);
      if (blocked) return blocked;
    }
  }

  const v4Hex = host.match(/::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/i);
  if (v4Hex) {
    const octets = decodeIpv4MappedHex(v4Hex[1], v4Hex[2]);
    if (octets) {
      const blocked = classifyBlockedIpv4(octets);
      if (blocked) return blocked;
    }
  }

  if (/^f[cd][0-9a-f]{0,2}:/i.test(host)) {
    return {
      code: "SSRF_IPV6_ULA",
      reason: "Blocked IPv6 unique-local address (fc00::/7)",
    };
  }

  if (/^fe[89ab][0-9a-f]?:/i.test(host)) {
    return {
      code: "SSRF_IPV6_LINK_LOCAL",
      reason: "Blocked IPv6 link-local address (fe80::/10)",
    };
  }

  if (/^ff[0-9a-f]{0,2}:/i.test(host)) {
    return {
      code: "SSRF_IPV6_MULTICAST",
      reason: "Blocked IPv6 multicast address (ff00::/8)",
    };
  }

  return {
    code: "SSRF_IP_LITERAL",
    reason: "Blocked direct IPv6 literal host; supply a public domain name",
  };
}

/**
 * Validates that a URL targets a public HTTPS domain on standard port 443.
 * Note: Application-layer validation blocks schemes, credentials, non-443 ports,
 * internal suffixes, IPv4/IPv6 private/loopback/link-local/CGNAT/metadata literals,
 * and direct IP hosts. In production Cloudflare Workers, network egress controls
 * enforce post-DNS isolation as defense in depth.
 */
export function validatePublicHttpsUrl(rawUrl: string): UrlValidationResult {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { ok: false, code: "INVALID_URL", reason: "URL is required" };
  }

  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return { ok: false, code: "INVALID_URL", reason: "Malformed URL syntax" };
  }

  if (url.protocol !== "https:") {
    return {
      ok: false,
      code: "SSRF_SCHEME_BLOCKED",
      reason: `Blocked scheme "${url.protocol}" — only public https:// URLs are permitted`,
    };
  }

  if (url.username || url.password) {
    return {
      ok: false,
      code: "SSRF_CREDENTIALS_BLOCKED",
      reason: "Blocked embedded credentials in URL",
    };
  }

  if (url.port !== "" && url.port !== "443") {
    return {
      ok: false,
      code: "SSRF_PORT_BLOCKED",
      reason: `Blocked non-standard port ":${url.port}" — only port 443 is permitted`,
    };
  }

  const host = url.hostname.toLowerCase().replace(/\.+$/, "");
  if (!host) {
    return { ok: false, code: "INVALID_URL", reason: "Missing hostname" };
  }

  if (
    BLOCKED_HOSTNAMES.has(host) ||
    BLOCKED_SUFFIXES.some((suffix) => host.endsWith(suffix))
  ) {
    return {
      ok: false,
      code: "SSRF_INTERNAL_HOST",
      reason: `Blocked internal or reserved hostname "${host}"`,
    };
  }

  const ipv6Blocked = classifyBlockedIpv6(host);
  if (ipv6Blocked) {
    return { ok: false, ...ipv6Blocked };
  }

  const octets = parseIpv4Quad(host);
  if (octets) {
    const ipv4Blocked = classifyBlockedIpv4(octets);
    if (ipv4Blocked) {
      return { ok: false, ...ipv4Blocked };
    }
    return {
      ok: false,
      code: "SSRF_IP_LITERAL",
      reason:
        "Blocked direct IPv4 literal host; use a public DNS hostname instead",
    };
  }

  if (!host.includes(".")) {
    return {
      ok: false,
      code: "SSRF_SINGLE_LABEL",
      reason: `Blocked single-label hostname "${host}"`,
    };
  }

  const tld = host.slice(host.lastIndexOf(".") + 1);
  if (/^\d+$/.test(tld)) {
    return {
      ok: false,
      code: "SSRF_NUMERIC_HOST",
      reason: "Blocked numeric or obfuscated IP hostname",
    };
  }

  return { ok: true, url };
}

export interface RedirectHop {
  from: string;
  status: number;
  to: string;
}

export type SafeFetchResult =
  | {
      ok: true;
      requestedUrl: string;
      finalUrl: string;
      status: number;
      contentType: string;
      html: string;
      rawBytes: number;
      truncated: boolean;
      redirectChain: RedirectHop[];
      headers: {
        xRobotsTag: string | null;
        contentUsage: string | null;
        cacheControl: string | null;
        vary: string | null;
        server: string | null;
      };
      elapsedMs: number;
    }
  | {
      ok: false;
      status: number;
      code: string;
      reason: string;
      blockedUrl?: string;
      redirectChain: RedirectHop[];
    };

export interface SafeFetchOptions {
  userAgent?: string;
  maxRedirects?: number;
  maxBytes?: number;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

const DEFAULT_MAX_REDIRECTS = 5;
const DEFAULT_MAX_BYTES = 512 * 1024;
const DEFAULT_TIMEOUT_MS = 8000;
const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);

async function readCappedUtf8(
  response: Response,
  maxBytes: number,
): Promise<{ text: string; bytes: number; truncated: boolean }> {
  if (!response.body) {
    const fallbackText = await response.text();
    const encoded = new TextEncoder().encode(fallbackText);
    if (encoded.byteLength <= maxBytes) {
      return { text: fallbackText, bytes: encoded.byteLength, truncated: false };
    }
    const sliced = encoded.slice(0, maxBytes);
    return {
      text: new TextDecoder("utf-8", { fatal: false }).decode(sliced),
      bytes: sliced.byteLength,
      truncated: true,
    };
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  let truncated = false;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value || value.byteLength === 0) continue;

      if (totalBytes + value.byteLength > maxBytes) {
        const remaining = maxBytes - totalBytes;
        if (remaining > 0) {
          chunks.push(value.slice(0, remaining));
          totalBytes += remaining;
        }
        truncated = true;
        await reader.cancel();
        break;
      }

      chunks.push(value);
      totalBytes += value.byteLength;
    }
  } finally {
    reader.releaseLock();
  }

  const merged = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }

  return {
    text: new TextDecoder("utf-8", { fatal: false }).decode(merged),
    bytes: totalBytes,
    truncated,
  };
}

export async function safeFetchPublicHtml(
  rawUrl: string,
  options: SafeFetchOptions = {},
): Promise<SafeFetchResult> {
  const maxRedirects = options.maxRedirects ?? DEFAULT_MAX_REDIRECTS;
  const maxBytes = options.maxBytes ?? DEFAULT_MAX_BYTES;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const fetchFn = options.fetchImpl ?? fetch;
  const userAgent = options.userAgent ?? CRAWLER_USER_AGENTS.claudebot.userAgent;

  const initialValidation = validatePublicHttpsUrl(rawUrl);
  if (!initialValidation.ok) {
    return {
      ok: false,
      status: 403,
      code: initialValidation.code,
      reason: initialValidation.reason,
      blockedUrl: rawUrl.trim(),
      redirectChain: [],
    };
  }

  const requestedUrl = initialValidation.url.toString();
  let currentUrl = initialValidation.url;
  const redirectChain: RedirectHop[] = [];
  const startedAt = Date.now();

  for (let hop = 0; hop <= maxRedirects; hop += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let response: Response;

    try {
      response = await fetchFn(currentUrl.toString(), {
        method: "GET",
        redirect: "manual",
        signal: controller.signal,
        headers: {
          "User-Agent": userAgent,
          Accept:
            "text/html,application/xhtml+xml;q=0.9,text/plain;q=0.2,*/*;q=0.1",
          "Accept-Language": "en-US,en;q=0.8",
        },
      });
    } catch (error) {
      clearTimeout(timer);
      const isTimeout =
        error instanceof Error &&
        (error.name === "AbortError" || error.name === "TimeoutError");
      return {
        ok: false,
        status: isTimeout ? 504 : 502,
        code: isTimeout ? "FETCH_TIMEOUT" : "FETCH_NETWORK_ERROR",
        reason: isTimeout
          ? `Upstream request timed out after ${timeoutMs} ms`
          : `Upstream fetch failed: ${error instanceof Error ? error.message : String(error)}`,
        redirectChain,
      };
    } finally {
      clearTimeout(timer);
    }

    if (REDIRECT_STATUSES.has(response.status)) {
      const location = response.headers.get("Location");
      if (!location) {
        return {
          ok: false,
          status: 502,
          code: "REDIRECT_MISSING_LOCATION",
          reason: `Upstream returned HTTP ${response.status} without a Location header`,
          redirectChain,
        };
      }

      if (hop >= maxRedirects) {
        return {
          ok: false,
          status: 502,
          code: "TOO_MANY_REDIRECTS",
          reason: `Exceeded redirect limit of ${maxRedirects} hops`,
          redirectChain,
        };
      }

      let resolvedNext: string;
      try {
        resolvedNext = new URL(location, currentUrl).toString();
      } catch {
        return {
          ok: false,
          status: 403,
          code: "REDIRECT_INVALID_TARGET",
          reason: `Blocked malformed redirect target "${location}"`,
          blockedUrl: location,
          redirectChain,
        };
      }

      const hopValidation = validatePublicHttpsUrl(resolvedNext);
      redirectChain.push({
        from: currentUrl.toString(),
        status: response.status,
        to: resolvedNext,
      });

      if (!hopValidation.ok) {
        return {
          ok: false,
          status: 403,
          code: `REDIRECT_${hopValidation.code}`,
          reason: `Unsafe redirect hop blocked (${response.status} -> ${resolvedNext}): ${hopValidation.reason}`,
          blockedUrl: resolvedNext,
          redirectChain,
        };
      }

      currentUrl = hopValidation.url;
      continue;
    }

    const contentType = (response.headers.get("Content-Type") || "").trim();
    const mime = contentType.split(";")[0].trim().toLowerCase();
    const isHtmlLike =
      mime === "" ||
      mime === "text/html" ||
      mime === "application/xhtml+xml" ||
      mime === "text/plain";

    if (!isHtmlLike) {
      return {
        ok: false,
        status: 415,
        code: "NON_HTML_RESPONSE",
        reason: `Target returned unsupported Content-Type "${contentType}" (expected text/html)`,
        redirectChain,
      };
    }

    const { text, bytes, truncated } = await readCappedUtf8(response, maxBytes);

    return {
      ok: true,
      requestedUrl,
      finalUrl: currentUrl.toString(),
      status: response.status,
      contentType: contentType || "text/html",
      html: text,
      rawBytes: bytes,
      truncated,
      redirectChain,
      headers: {
        xRobotsTag: response.headers.get("X-Robots-Tag"),
        contentUsage: response.headers.get("Content-Usage"),
        cacheControl: response.headers.get("Cache-Control"),
        vary: response.headers.get("Vary"),
        server: response.headers.get("Server"),
      },
      elapsedMs: Date.now() - startedAt,
    };
  }

  return {
    ok: false,
    status: 502,
    code: "TOO_MANY_REDIRECTS",
    reason: `Exceeded redirect limit of ${maxRedirects} hops`,
    redirectChain,
  };
}
