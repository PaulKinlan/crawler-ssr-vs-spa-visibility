export type VisibilityClassification =
  | "SSR Content-Rich"
  | "Hydration-Heavy RSC/JSON"
  | "Streaming/Deferred Ambiguous"
  | "Empty Client SPA Shell";

export interface MountContainerMetric {
  selector: string;
  tagName: string;
  id: string | null;
  childElementCount: number;
  visibleWordsInside: number;
  isEmpty: boolean;
}

export interface ScriptMetrics {
  totalCount: number;
  externalCount: number;
  inlineCount: number;
  inlineBytes: number;
  externalTagBytes: number;
  totalFootprintBytes: number;
  externalSources: string[];
}

export interface HydrationMetrics {
  nextDataBytes: number;
  nuxtDataBytes: number;
  reactFlightBytes: number;
  reactFlightChunkCount: number;
  jsonLdBytes: number;
  totalHydrationBytes: number;
  hydrationExtractableWords: number;
  detectedFrameworks: string[];
}

export interface CrawlerDirectiveMetrics {
  httpXRobotsTag: string | null;
  httpContentUsage: string | null;
  metaRobots: string | null;
  metaGooglebot: string | null;
  blocksAiTraining: boolean;
  summary: string;
}

export interface DetectorComparison {
  naiveEmptyMountVerdict: "EMPTY_SPA_SHELL" | "POPULATED_HTML";
  naiveStripTagWords: number;
  streamingAwareVerdict: VisibilityClassification;
  falsePositiveDetected: boolean;
  explanation: string;
}

export interface AuditReport {
  sourceLabel: string;
  parserEngine: "HTMLRewriter" | "fallback-parser";
  rawHtmlBytes: number;
  title: string;
  metaDescription: string;
  canonicalUrl: string | null;
  visibleWords: number;
  visibleChars: number;
  visibleTextPreview: string;
  textToHtmlRatio: number;
  templateHiddenWords: number;
  templateHiddenPreview: string;
  noscriptWords: number;
  noscriptPreview: string;
  scripts: ScriptMetrics;
  hydration: HydrationMetrics;
  mounts: {
    containers: MountContainerMetric[];
    emptyMountMarkers: string[];
    hasEmptyMount: boolean;
  };
  crawlerDirectives: CrawlerDirectiveMetrics;
  detectorComparison: DetectorComparison;
  classification: VisibilityClassification;
  classificationReasons: string[];
}

export interface AuditOptions {
  sourceLabel?: string;
  httpHeaders?: {
    xRobotsTag?: string | null;
    contentUsage?: string | null;
  };
  forceFallbackParser?: boolean;
}

interface RawExtractedSignals {
  title: string;
  metaDescription: string;
  canonicalUrl: string | null;
  metaRobots: string | null;
  metaGooglebot: string | null;
  visibleBodyText: string;
  visibleDocText: string;
  sawBodyTag: boolean;
  templateHiddenText: string;
  noscriptText: string;
  scripts: Array<{
    id: string | null;
    type: string | null;
    src: string | null;
    dataNextF: string | null;
    rawTagBytes: number;
    bodyText: string;
  }>;
  mounts: Array<{
    selector: string;
    tagName: string;
    id: string | null;
    childElementCount: number;
    visibleText: string;
  }>;
}

const TEXT_ENCODER = new TextEncoder();

const VOID_ELEMENTS = new Set([
  "area",
  "base",
  "br",
  "col",
  "embed",
  "hr",
  "img",
  "input",
  "link",
  "meta",
  "param",
  "source",
  "track",
  "wbr",
]);

const MOUNT_IDS = new Set([
  "root",
  "app",
  "__next",
  "__nuxt",
  "svelte",
  "main-app",
]);

const MOUNT_CUSTOM_TAGS = new Set(["app-root", "chromestatus-app"]);

export function utf8Bytes(input: string): number {
  return TEXT_ENCODER.encode(input).byteLength;
}

export function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&rsquo;|&lsquo;/g, "'")
    .replace(/&rdquo;|&ldquo;/g, '"')
    .replace(/&mdash;/g, "—")
    .replace(/&ndash;/g, "–")
    .replace(/&hellip;|&mldr;/g, "...")
    .replace(/&#x([0-9a-fA-F]+);/g, (_match, hex) => {
      const cp = Number.parseInt(hex, 16);
      return Number.isFinite(cp) && cp > 0 && cp <= 0x10ffff
        ? String.fromCodePoint(cp)
        : "";
    })
    .replace(/&#(\d+);/g, (_match, dec) => {
      const cp = Number.parseInt(dec, 10);
      return Number.isFinite(cp) && cp > 0 && cp <= 0x10ffff
        ? String.fromCodePoint(cp)
        : "";
    })
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, " ");
}

export function normalizeWhitespace(input: string): string {
  return decodeHtmlEntities(input)
    .replace(/\s+/g, " ")
    .replace(/\s+([.,;:!?)\]])/g, "$1")
    .replace(/([(\[])\s+/g, "$1")
    .trim();
}

export function countWords(input: string): number {
  const normalized = normalizeWhitespace(input);
  if (!normalized) return 0;
  const tokens = normalized.match(/[A-Za-z0-9\u00C0-\u024F][A-Za-z0-9\u00C0-\u024F'_-]*/g);
  return tokens ? tokens.length : 0;
}

function matchMountSelector(
  tagName: string,
  id: string | null,
  hasReactRoot: boolean,
  hasVueApp: boolean,
): string | null {
  const lowerTag = tagName.toLowerCase();
  if (id && MOUNT_IDS.has(id)) {
    return `#${id}`;
  }
  if (MOUNT_CUSTOM_TAGS.has(lowerTag)) {
    return `<${lowerTag}>`;
  }
  if (hasReactRoot) {
    return `${lowerTag}[data-reactroot]`;
  }
  if (hasVueApp) {
    return `${lowerTag}[data-v-app]`;
  }
  return null;
}

/**
 * Counts approximate human prose words embedded inside JSON or React Flight
 * script payloads by scanning quoted string values with spaces.
 */
function extractHydrationProseWords(scriptBody: string): number {
  let words = 0;
  const stringRegex = /"((?:\\.|[^"\\]){16,})"/g;
  let match: RegExpExecArray | null;
  while ((match = stringRegex.exec(scriptBody)) !== null) {
    const raw = match[1]
      .replace(/\\"/g, '"')
      .replace(/\\n/g, " ")
      .replace(/\\t/g, " ")
      .replace(/\\\\/g, "\\");
    if (!raw.includes(" ")) continue;
    if (/^https?:\/\//i.test(raw.trim())) continue;
    if (/^\/[a-z0-9/_.-]+$/i.test(raw.trim())) continue;
    const cleaned = raw.replace(/<[^>]+>/g, " ");
    const w = countWords(cleaned);
    if (w >= 4) {
      words += w;
    }
  }
  return words;
}

function parseAttributes(attrText: string): Map<string, string> {
  const attrs = new Map<string, string>();
  const re =
    /([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(attrText)) !== null) {
    const name = m[1].toLowerCase();
    const val = m[2] ?? m[3] ?? m[4] ?? "";
    attrs.set(name, decodeHtmlEntities(val));
  }
  return attrs;
}

/**
 * Pure TypeScript streaming state-machine HTML extractor with parity against
 * Cloudflare Workers HTMLRewriter for Node unit testing.
 */
function extractSignalsFallback(html: string): RawExtractedSignals {
  let title = "";
  let metaDescription = "";
  let canonicalUrl: string | null = null;
  let metaRobots: string | null = null;
  let metaGooglebot: string | null = null;

  let sawBodyTag = false;
  let inHead = false;
  let inBody = false;
  let inTitle = false;
  let styleDepth = 0;
  let svgDepth = 0;
  let noscriptDepth = 0;
  let templateDepth = 0;
  let hiddenDepth = 0;

  const visibleBodyParts: string[] = [];
  const visibleDocParts: string[] = [];
  const templateHiddenParts: string[] = [];
  const noscriptParts: string[] = [];

  const scripts: RawExtractedSignals["scripts"] = [];
  const completedMounts: RawExtractedSignals["mounts"] = [];

  interface OpenElement {
    tag: string;
    isHidden: boolean;
    mountIndex: number | null;
  }

  const stack: OpenElement[] = [];
  const activeMounts: Array<{
    selector: string;
    tagName: string;
    id: string | null;
    childElementCount: number;
    visibleParts: string[];
  }> = [];

  const len = html.length;
  let i = 0;

  function appendText(text: string): void {
    if (!text) return;
    if (inTitle) {
      title += text;
    }
    if (styleDepth > 0 || svgDepth > 0) return;

    if (noscriptDepth > 0) {
      noscriptParts.push(text);
      return;
    }

    if (templateDepth > 0 || hiddenDepth > 0) {
      if (!inHead) {
        templateHiddenParts.push(text);
      }
      return;
    }

    if (!inHead) {
      visibleDocParts.push(text);
      if (inBody) {
        visibleBodyParts.push(text);
      }
      for (const m of activeMounts) {
        m.visibleParts.push(text);
      }
    }
  }

  function closeTag(closingTag: string): void {
    const tag = closingTag.toLowerCase();
    if (tag === "head") inHead = false;
    if (tag === "body") inBody = false;
    if (tag === "title") inTitle = false;

    for (let idx = stack.length - 1; idx >= 0; idx -= 1) {
      if (stack[idx].tag === tag) {
        const popped = stack.splice(idx);
        for (let p = popped.length - 1; p >= 0; p -= 1) {
          const item = popped[p];
          if (item.tag === "style") styleDepth = Math.max(0, styleDepth - 1);
          if (item.tag === "svg") svgDepth = Math.max(0, svgDepth - 1);
          if (item.tag === "noscript")
            noscriptDepth = Math.max(0, noscriptDepth - 1);
          if (item.tag === "template")
            templateDepth = Math.max(0, templateDepth - 1);
          if (item.isHidden) hiddenDepth = Math.max(0, hiddenDepth - 1);
          if (item.mountIndex !== null) {
            const mount = activeMounts.pop();
            if (mount) {
              completedMounts.push({
                selector: mount.selector,
                tagName: mount.tagName,
                id: mount.id,
                childElementCount: mount.childElementCount,
                visibleText: mount.visibleParts.join(" "),
              });
            }
          }
        }
        break;
      }
    }
  }

  while (i < len) {
    const lt = html.indexOf("<", i);
    if (lt === -1) {
      appendText(html.slice(i));
      break;
    }

    if (lt > i) {
      appendText(html.slice(i, lt));
    }

    // Comment <!-- ... -->
    if (html.startsWith("<!--", lt)) {
      const endComment = html.indexOf("-->", lt + 4);
      i = endComment === -1 ? len : endComment + 3;
      continue;
    }

    // Doctype / declaration / PI
    if (html[lt + 1] === "!" || html[lt + 1] === "?") {
      const gt = html.indexOf(">", lt + 2);
      i = gt === -1 ? len : gt + 1;
      continue;
    }

    // Closing tag
    if (html[lt + 1] === "/") {
      const gt = html.indexOf(">", lt + 2);
      if (gt === -1) break;
      const closeName = html
        .slice(lt + 2, gt)
        .trim()
        .split(/\s+/)[0]
        .toLowerCase();
      closeTag(closeName);
      i = gt + 1;
      continue;
    }

    // Opening tag — respect quoted attribute values
    let gt = lt + 1;
    let quote: string | null = null;
    while (gt < len) {
      const ch = html[gt];
      if (quote) {
        if (ch === quote) quote = null;
      } else if (ch === '"' || ch === "'") {
        quote = ch;
      } else if (ch === ">") {
        break;
      }
      gt += 1;
    }
    if (gt >= len) break;

    const rawTag = html.slice(lt + 1, gt);
    const selfClosing = rawTag.trimEnd().endsWith("/");
    const trimmedTag = selfClosing
      ? rawTag.trimEnd().slice(0, -1).trimEnd()
      : rawTag.trimEnd();
    const spaceIdx = trimmedTag.search(/\s/);
    const tagName = (
      spaceIdx === -1 ? trimmedTag : trimmedTag.slice(0, spaceIdx)
    ).toLowerCase();

    if (!tagName || !/^[a-z][a-z0-9:-]*$/i.test(tagName)) {
      appendText("<");
      i = lt + 1;
      continue;
    }

    const attrText = spaceIdx === -1 ? "" : trimmedTag.slice(spaceIdx + 1);
    const attrs = parseAttributes(attrText);

    // Handle raw <script> blocks verbatim
    if (tagName === "script") {
      const openEnd = gt + 1;
      let bodyText = "";
      let nextPos = openEnd;
      if (!selfClosing) {
        const closeRe = /<\/script\s*>/gi;
        closeRe.lastIndex = openEnd;
        const closeMatch = closeRe.exec(html);
        if (closeMatch) {
          bodyText = html.slice(openEnd, closeMatch.index);
          nextPos = closeMatch.index + closeMatch[0].length;
        } else {
          bodyText = html.slice(openEnd);
          nextPos = len;
        }
      }

      const fullScriptSlice = html.slice(lt, nextPos);
      scripts.push({
        id: attrs.get("id") || null,
        type: attrs.get("type") || null,
        src: attrs.get("src") || null,
        dataNextF: attrs.get("data-next-f") || null,
        rawTagBytes: utf8Bytes(fullScriptSlice),
        bodyText,
      });

      i = nextPos;
      continue;
    }

    // Handle <meta> and <link>
    if (tagName === "meta") {
      const name = (attrs.get("name") || "").toLowerCase();
      const content = attrs.get("content") || "";
      if (name === "description" && !metaDescription) {
        metaDescription = content;
      } else if (name === "robots") {
        metaRobots = content || null;
      } else if (name === "googlebot") {
        metaGooglebot = content || null;
      }
      i = gt + 1;
      continue;
    }

    if (tagName === "link") {
      const rel = (attrs.get("rel") || "").toLowerCase().split(/\s+/);
      const href = attrs.get("href") || "";
      if (rel.includes("canonical") && href && !canonicalUrl) {
        canonicalUrl = href;
      }
      i = gt + 1;
      continue;
    }

    // Count non-ignored child elements inside active mount containers
    if (
      activeMounts.length > 0 &&
      tagName !== "script" &&
      tagName !== "style" &&
      tagName !== "template" &&
      tagName !== "noscript" &&
      !attrs.has("hidden")
    ) {
      for (const m of activeMounts) {
        m.childElementCount += 1;
      }
    }

    const isVoid = selfClosing || VOID_ELEMENTS.has(tagName);
    const idAttr = attrs.get("id") || null;
    const mountSelector = matchMountSelector(
      tagName,
      idAttr,
      attrs.has("data-reactroot"),
      attrs.has("data-v-app"),
    );

    if (isVoid) {
      if (mountSelector) {
        completedMounts.push({
          selector: mountSelector,
          tagName,
          id: idAttr,
          childElementCount: 0,
          visibleText: "",
        });
      }
      i = gt + 1;
      continue;
    }

    if (tagName === "head") inHead = true;
    if (tagName === "body") {
      sawBodyTag = true;
      inBody = true;
      inHead = false;
    }
    if (tagName === "title") inTitle = true;
    if (tagName === "style") styleDepth += 1;
    if (tagName === "svg") svgDepth += 1;
    if (tagName === "noscript") noscriptDepth += 1;
    if (tagName === "template") templateDepth += 1;

    const isHidden = attrs.has("hidden");
    if (isHidden) hiddenDepth += 1;

    let mountIndex: number | null = null;
    if (mountSelector) {
      mountIndex = activeMounts.length;
      activeMounts.push({
        selector: mountSelector,
        tagName,
        id: idAttr,
        childElementCount: 0,
        visibleParts: [],
      });
    }

    stack.push({ tag: tagName, isHidden, mountIndex });
    i = gt + 1;
  }

  // Flush any unclosed mounts
  while (activeMounts.length > 0) {
    const mount = activeMounts.pop();
    if (mount) {
      completedMounts.push({
        selector: mount.selector,
        tagName: mount.tagName,
        id: mount.id,
        childElementCount: mount.childElementCount,
        visibleText: mount.visibleParts.join(" "),
      });
    }
  }

  return {
    title: normalizeWhitespace(title),
    metaDescription: normalizeWhitespace(metaDescription),
    canonicalUrl,
    metaRobots,
    metaGooglebot,
    visibleBodyText: visibleBodyParts.join(" "),
    visibleDocText: visibleDocParts.join(" "),
    sawBodyTag,
    templateHiddenText: templateHiddenParts.join(" "),
    noscriptText: noscriptParts.join(" "),
    scripts,
    mounts: completedMounts,
  };
}

/**
 * Native Cloudflare Workers streaming HTMLRewriter extractor.
 */
async function extractSignalsWithHtmlRewriter(
  html: string,
): Promise<RawExtractedSignals> {
  let titleBuf = "";
  let metaDescription = "";
  let canonicalUrl: string | null = null;
  let metaRobots: string | null = null;
  let metaGooglebot: string | null = null;

  let sawBodyTag = false;
  let headDepth = 0;
  let bodyDepth = 0;
  let titleDepth = 0;
  let scriptDepth = 0;
  let styleDepth = 0;
  let svgDepth = 0;
  let noscriptDepth = 0;
  let templateDepth = 0;
  let hiddenDepth = 0;

  const visibleBodyParts: string[] = [];
  const visibleDocParts: string[] = [];
  const templateHiddenParts: string[] = [];
  const noscriptParts: string[] = [];

  const scripts: RawExtractedSignals["scripts"] = [];
  let activeScript: {
    id: string | null;
    type: string | null;
    src: string | null;
    dataNextF: string | null;
    openApproxBytes: number;
    bodyText: string;
  } | null = null;

  const completedMounts: RawExtractedSignals["mounts"] = [];
  const activeMounts: Array<{
    selector: string;
    tagName: string;
    id: string | null;
    childElementCount: number;
    visibleParts: string[];
  }> = [];

  const rewriter = new HTMLRewriter()
    .on("head", {
      element(el) {
        headDepth += 1;
        el.onEndTag(() => {
          headDepth = Math.max(0, headDepth - 1);
        });
      },
    })
    .on("body", {
      element(el) {
        sawBodyTag = true;
        bodyDepth += 1;
        el.onEndTag(() => {
          bodyDepth = Math.max(0, bodyDepth - 1);
        });
      },
    })
    .on("title", {
      element(el) {
        titleDepth += 1;
        el.onEndTag(() => {
          titleDepth = Math.max(0, titleDepth - 1);
        });
      },
    })
    .on("meta", {
      element(el) {
        const name = (el.getAttribute("name") || "").toLowerCase();
        const content = el.getAttribute("content") || "";
        if (name === "description" && !metaDescription) {
          metaDescription = content;
        } else if (name === "robots") {
          metaRobots = content || null;
        } else if (name === "googlebot") {
          metaGooglebot = content || null;
        }
      },
    })
    .on("link[rel]", {
      element(el) {
        const rel = (el.getAttribute("rel") || "").toLowerCase().split(/\s+/);
        const href = el.getAttribute("href") || "";
        if (rel.includes("canonical") && href && !canonicalUrl) {
          canonicalUrl = href;
        }
      },
    })
    .on("script", {
      element(el) {
        scriptDepth += 1;
        const id = el.getAttribute("id");
        const type = el.getAttribute("type");
        const src = el.getAttribute("src");
        const dataNextF = el.getAttribute("data-next-f");

        let attrBytes = "<script></script>".length;
        const rawAttrs = el.attributes as unknown as Iterable<[string, string]>;
        for (const [k, v] of rawAttrs) {
          attrBytes += k.length + v.length + 4;
        }

        const entry = {
          id,
          type,
          src,
          dataNextF,
          openApproxBytes: attrBytes,
          bodyText: "",
        };
        activeScript = entry;

        el.onEndTag(() => {
          scriptDepth = Math.max(0, scriptDepth - 1);
          scripts.push({
            id: entry.id,
            type: entry.type,
            src: entry.src,
            dataNextF: entry.dataNextF,
            rawTagBytes: entry.openApproxBytes + utf8Bytes(entry.bodyText),
            bodyText: entry.bodyText,
          });
          if (activeScript === entry) {
            activeScript = null;
          }
        });
      },
    })
    .on("style", {
      element(el) {
        styleDepth += 1;
        el.onEndTag(() => {
          styleDepth = Math.max(0, styleDepth - 1);
        });
      },
    })
    .on("svg", {
      element(el) {
        svgDepth += 1;
        el.onEndTag(() => {
          svgDepth = Math.max(0, svgDepth - 1);
        });
      },
    })
    .on("noscript", {
      element(el) {
        noscriptDepth += 1;
        el.onEndTag(() => {
          noscriptDepth = Math.max(0, noscriptDepth - 1);
        });
      },
    })
    .on("template", {
      element(el) {
        templateDepth += 1;
        el.onEndTag(() => {
          templateDepth = Math.max(0, templateDepth - 1);
        });
      },
    })
    .on("[hidden]", {
      element(el) {
        if (VOID_ELEMENTS.has(el.tagName.toLowerCase())) return;
        hiddenDepth += 1;
        el.onEndTag(() => {
          hiddenDepth = Math.max(0, hiddenDepth - 1);
        });
      },
    })
    .on("*", {
      element(el) {
        const tag = el.tagName.toLowerCase();
        if (
          activeMounts.length > 0 &&
          tag !== "script" &&
          tag !== "style" &&
          tag !== "template" &&
          tag !== "noscript" &&
          !el.hasAttribute("hidden")
        ) {
          for (const m of activeMounts) {
            m.childElementCount += 1;
          }
        }

        const id = el.getAttribute("id");
        const selector = matchMountSelector(
          tag,
          id,
          el.hasAttribute("data-reactroot"),
          el.hasAttribute("data-v-app"),
        );

        if (selector) {
          const tracker = {
            selector,
            tagName: tag,
            id,
            childElementCount: 0,
            visibleParts: [] as string[],
          };
          activeMounts.push(tracker);
          el.onEndTag(() => {
            const idx = activeMounts.lastIndexOf(tracker);
            if (idx !== -1) activeMounts.splice(idx, 1);
            completedMounts.push({
              selector: tracker.selector,
              tagName: tracker.tagName,
              id: tracker.id,
              childElementCount: tracker.childElementCount,
              visibleText: tracker.visibleParts.join(" "),
            });
          });
        }
      },
    })
    .onDocument({
      text(chunk) {
        const text = chunk.text;
        if (!text) return;

        if (scriptDepth > 0 && activeScript) {
          activeScript.bodyText += text;
          return;
        }
        if (titleDepth > 0) {
          titleBuf += text;
        }
        if (styleDepth > 0 || svgDepth > 0) return;

        if (noscriptDepth > 0) {
          noscriptParts.push(text);
          return;
        }

        if (templateDepth > 0 || hiddenDepth > 0) {
          if (headDepth === 0) {
            templateHiddenParts.push(text);
          }
          return;
        }

        if (headDepth === 0) {
          visibleDocParts.push(text);
          if (bodyDepth > 0) {
            visibleBodyParts.push(text);
          }
          for (const m of activeMounts) {
            m.visibleParts.push(text);
          }
        }
      },
    });

  const transformed = rewriter.transform(
    new Response(html, {
      headers: { "Content-Type": "text/html; charset=utf-8" },
    }),
  );
  await transformed.arrayBuffer();

  return {
    title: normalizeWhitespace(titleBuf),
    metaDescription: normalizeWhitespace(metaDescription),
    canonicalUrl,
    metaRobots,
    metaGooglebot,
    visibleBodyText: visibleBodyParts.join(" "),
    visibleDocText: visibleDocParts.join(" "),
    sawBodyTag,
    templateHiddenText: templateHiddenParts.join(" "),
    noscriptText: noscriptParts.join(" "),
    scripts,
    mounts: completedMounts,
  };
}

const NAIVE_EMPTY_MOUNT_REGEX =
  /<(?:div|main|section|app-root|chromestatus-app)\b[^>]*(?:\bid\s*=\s*["'](?:root|app|__next|__nuxt|svelte|main-app)["']|data-reactroot|data-v-app)[^>]*>\s*(?:<!--[\s\S]*?-->\s*)*<\/(?:div|main|section|app-root|chromestatus-app)>|<(?:app-root|chromestatus-app)\b[^>]*>\s*<\/(?:app-root|chromestatus-app)>/i;

function computeCrawlerDirectives(
  signals: RawExtractedSignals,
  httpHeaders?: { xRobotsTag?: string | null; contentUsage?: string | null },
): CrawlerDirectiveMetrics {
  const httpXRobotsTag = httpHeaders?.xRobotsTag?.trim() || null;
  const httpContentUsage = httpHeaders?.contentUsage?.trim() || null;
  const metaRobots = signals.metaRobots?.trim() || null;
  const metaGooglebot = signals.metaGooglebot?.trim() || null;

  const combinedRobots = [httpXRobotsTag, metaRobots, metaGooglebot]
    .filter(Boolean)
    .join(", ")
    .toLowerCase();
  const contentUsageLower = (httpContentUsage || "").toLowerCase();

  const blocksAiTraining =
    /\bnoai\b|\bnoimageai\b|\bnoindex\b/.test(combinedRobots) ||
    /\btrain-ai\s*=\s*n\b|\bbots\s*=\s*n\b/.test(contentUsageLower);

  const parts: string[] = [];
  if (httpContentUsage) parts.push(`Content-Usage: ${httpContentUsage}`);
  if (httpXRobotsTag) parts.push(`X-Robots-Tag: ${httpXRobotsTag}`);
  if (metaRobots) parts.push(`meta[robots]: ${metaRobots}`);
  if (metaGooglebot) parts.push(`meta[googlebot]: ${metaGooglebot}`);

  return {
    httpXRobotsTag,
    httpContentUsage,
    metaRobots,
    metaGooglebot,
    blocksAiTraining,
    summary:
      parts.length > 0
        ? parts.join(" · ")
        : "No explicit X-Robots-Tag, Content-Usage, or meta robots directives",
  };
}

function buildAuditReport(
  html: string,
  signals: RawExtractedSignals,
  parserEngine: "HTMLRewriter" | "fallback-parser",
  options: AuditOptions,
): AuditReport {
  const rawHtmlBytes = utf8Bytes(html);
  const rawVisibleText = signals.sawBodyTag
    ? signals.visibleBodyText
    : signals.visibleDocText;
  const normalizedVisible = normalizeWhitespace(rawVisibleText);
  const visibleWords = countWords(normalizedVisible);
  const visibleChars = normalizedVisible.length;
  const visibleTextPreview =
    normalizedVisible.length > 1600
      ? `${normalizedVisible.slice(0, 1600)}...`
      : normalizedVisible;

  const normalizedTemplate = normalizeWhitespace(signals.templateHiddenText);
  const templateHiddenWords = countWords(normalizedTemplate);
  const templateHiddenPreview =
    normalizedTemplate.length > 800
      ? `${normalizedTemplate.slice(0, 800)}...`
      : normalizedTemplate;

  const normalizedNoscript = normalizeWhitespace(signals.noscriptText);
  const noscriptWords = countWords(normalizedNoscript);
  const noscriptPreview =
    normalizedNoscript.length > 400
      ? `${normalizedNoscript.slice(0, 400)}...`
      : normalizedNoscript;

  const textToHtmlRatio =
    rawHtmlBytes > 0 ? Number((visibleChars / rawHtmlBytes).toFixed(4)) : 0;

  // Script and hydration analysis
  let externalCount = 0;
  let inlineCount = 0;
  let inlineBytes = 0;
  let externalTagBytes = 0;
  let totalFootprintBytes = 0;
  const externalSources: string[] = [];

  let nextDataBytes = 0;
  let nuxtDataBytes = 0;
  let reactFlightBytes = 0;
  let reactFlightChunkCount = 0;
  let jsonLdBytes = 0;
  let hydrationExtractableWords = 0;
  const frameworkSet = new Set<string>();

  for (const script of signals.scripts) {
    totalFootprintBytes += script.rawTagBytes;
    if (script.src) {
      externalCount += 1;
      externalTagBytes += script.rawTagBytes;
      if (externalSources.length < 15) {
        externalSources.push(script.src);
      }
      if (/\/_next\//.test(script.src)) {
        frameworkSet.add("Next.js");
      } else if (/\/_nuxt\//.test(script.src)) {
        frameworkSet.add("Nuxt");
      }
    } else {
      inlineCount += 1;
      const bodyBytes = utf8Bytes(script.bodyText);
      inlineBytes += bodyBytes;

      const scriptId = (script.id || "").trim();
      const scriptType = (script.type || "").toLowerCase().trim();
      const body = script.bodyText;

      if (scriptId === "__NEXT_DATA__") {
        nextDataBytes += bodyBytes;
        hydrationExtractableWords += extractHydrationProseWords(body);
        frameworkSet.add("Next.js (__NEXT_DATA__)");
      } else if (
        scriptId === "__NUXT_DATA__" ||
        /\bwindow\.__NUXT__\b|\b__NUXT__\s*=/.test(body)
      ) {
        nuxtDataBytes += bodyBytes;
        hydrationExtractableWords += extractHydrationProseWords(body);
        frameworkSet.add("Nuxt (__NUXT__)");
      } else if (
        Boolean(script.dataNextF) ||
        body.includes("self.__next_f.push") ||
        body.includes("__next_f.push")
      ) {
        reactFlightBytes += bodyBytes;
        const pushMatches = body.match(/__next_f\.push\s*\(/g);
        reactFlightChunkCount += pushMatches ? pushMatches.length : 1;
        hydrationExtractableWords += extractHydrationProseWords(body);
        frameworkSet.add("React Flight (self.__next_f)");
      } else if (scriptType === "application/ld+json") {
        jsonLdBytes += bodyBytes;
        hydrationExtractableWords += extractHydrationProseWords(body);
        frameworkSet.add("JSON-LD");
      }
    }
  }

  const totalHydrationBytes =
    nextDataBytes + nuxtDataBytes + reactFlightBytes + jsonLdBytes;

  // Mount container analysis
  const containers: MountContainerMetric[] = signals.mounts.map((m) => {
    const wordsInside = countWords(m.visibleText);
    const isEmpty = wordsInside <= 2 && m.childElementCount <= 1;
    if (m.selector === "#root") frameworkSet.add("SPA Mount (#root)");
    if (m.selector === "#app") frameworkSet.add("SPA Mount (#app)");
    if (m.selector === "#__next") frameworkSet.add("Next.js (#__next)");
    if (m.selector === "#__nuxt") frameworkSet.add("Nuxt (#__nuxt)");
    if (m.selector === "<app-root>") frameworkSet.add("Angular (<app-root>)");
    if (m.selector === "<chromestatus-app>") {
      frameworkSet.add("Web Component (<chromestatus-app>)");
    }
    return {
      selector: m.selector,
      tagName: m.tagName,
      id: m.id,
      childElementCount: m.childElementCount,
      visibleWordsInside: wordsInside,
      isEmpty,
    };
  });

  if (templateHiddenWords >= 20) {
    frameworkSet.add("Streaming SSR (<template hidden>)");
  }

  const emptyMountMarkers = containers
    .filter((c) => c.isEmpty)
    .map((c) => c.selector);
  const hasEmptyMount = emptyMountMarkers.length > 0;

  const crawlerDirectives = computeCrawlerDirectives(
    signals,
    options.httpHeaders,
  );

  // Classification logic
  let classification: VisibilityClassification;
  const reasons: string[] = [];

  const hasSubstantialDeferredContent =
    templateHiddenWords >= 30 ||
    (totalHydrationBytes >= 500 && hydrationExtractableWords >= 30) ||
    (reactFlightBytes >= 350 && hydrationExtractableWords >= 25);

  if (visibleWords < 60 && hasSubstantialDeferredContent) {
    classification = "Streaming/Deferred Ambiguous";
    reasons.push(
      `Direct visible body prose is low (${visibleWords} words)${hasEmptyMount ? ` with empty mount ${emptyMountMarkers.join(", ")}` : ""}, while deferred SSR or hydration payloads carry extractable text.`,
    );
    if (templateHiddenWords > 0) {
      reasons.push(
        `Detected ${templateHiddenWords} words inside <template> or [hidden] streaming SSR containers.`,
      );
    }
    if (totalHydrationBytes > 0) {
      reasons.push(
        `Detected ${totalHydrationBytes.toLocaleString("en-US")} B of inline hydration/Flight state (~${hydrationExtractableWords} embedded words).`,
      );
    }
    reasons.push(
      "Non-JS crawlers produce inconsistent extraction here depending on whether their parser reads <template> or RSC Flight payloads.",
    );
  } else if (
    (hasEmptyMount && visibleWords < 35) ||
    (visibleWords < 25 && !hasSubstantialDeferredContent)
  ) {
    classification = "Empty Client SPA Shell";
    if (hasEmptyMount) {
      reasons.push(
        `Primary mount container (${emptyMountMarkers.join(", ")}) arrived empty in raw HTML.`,
      );
    }
    reasons.push(
      `Only ${visibleWords} visible prose words appear in the initial ${rawHtmlBytes.toLocaleString("en-US")} B wire response.`,
    );
    if (externalCount > 0 || inlineCount > 0) {
      reasons.push(
        `Ships ${externalCount + inlineCount} <script> tags (${totalFootprintBytes.toLocaleString("en-US")} B HTML footprint) required to render content client-side.`,
      );
    }
    if (noscriptWords > 0) {
      reasons.push(
        `Fallback <noscript> block contains ${noscriptWords} words (ignored by standard visible-text extractors).`,
      );
    }
  } else if (
    totalHydrationBytes >= 2500 ||
    (totalHydrationBytes >= 1200 && totalHydrationBytes > visibleChars * 1.15)
  ) {
    classification = "Hydration-Heavy RSC/JSON";
    reasons.push(
      `Initial HTML includes ${visibleWords} visible prose words readable without JavaScript.`,
    );
    reasons.push(
      `Inline hydration/JSON-LD payloads occupy ${totalHydrationBytes.toLocaleString("en-US")} B (${Math.round((totalHydrationBytes / Math.max(1, rawHtmlBytes)) * 100)}% of raw HTML bytes).`,
    );
    if (nextDataBytes > 0) {
      reasons.push(`__NEXT_DATA__ payload: ${nextDataBytes.toLocaleString("en-US")} B.`);
    }
    if (reactFlightBytes > 0) {
      reasons.push(
        `React Flight chunks (${reactFlightChunkCount}): ${reactFlightBytes.toLocaleString("en-US")} B.`,
      );
    }
    if (jsonLdBytes > 0) {
      reasons.push(`JSON-LD payload: ${jsonLdBytes.toLocaleString("en-US")} B.`);
    }
  } else {
    classification = "SSR Content-Rich";
    reasons.push(
      `Initial wire HTML delivers ${visibleWords} visible prose words (${Math.round(textToHtmlRatio * 100)}% visible text-to-HTML ratio) before any script executes.`,
    );
    reasons.push(
      `Zero empty SPA mount shells and low hydration overhead (${totalHydrationBytes.toLocaleString("en-US")} B).`,
    );
    if (externalCount === 0 && inlineCount === 0) {
      reasons.push("Zero <script> tags required for full document readability.");
    }
  }

  // Naive vs Streaming-Aware comparison
  const naiveEmptyMountMatched = NAIVE_EMPTY_MOUNT_REGEX.test(html);
  const naiveEmptyMountVerdict: "EMPTY_SPA_SHELL" | "POPULATED_HTML" =
    naiveEmptyMountMatched ? "EMPTY_SPA_SHELL" : "POPULATED_HTML";

  // Naive tag stripper (strips tags without removing script/template/noscript contents)
  const naiveStripTagWords = countWords(html.replace(/<[^>]+>/g, " "));

  const falsePositiveDetected =
    (naiveEmptyMountVerdict === "EMPTY_SPA_SHELL" &&
      classification !== "Empty Client SPA Shell") ||
    (classification === "Empty Client SPA Shell" && naiveStripTagWords >= 60);

  let explanation: string;
  if (
    naiveEmptyMountVerdict === "EMPTY_SPA_SHELL" &&
    classification === "Streaming/Deferred Ambiguous"
  ) {
    explanation = `Falsification triggered: a naive empty-mount regex flags "${emptyMountMarkers.join(", ")}" as EMPTY_SPA_SHELL, missing ${templateHiddenWords} words in <template hidden> and ${totalHydrationBytes.toLocaleString("en-US")} B of React Flight / JSON state. Meanwhile a naive tag-stripper over-counts ${naiveStripTagWords} words by treating serialized JSON keys as visible prose.`;
  } else if (
    naiveEmptyMountVerdict === "EMPTY_SPA_SHELL" &&
    classification !== "Empty Client SPA Shell"
  ) {
    explanation = `Naive empty-mount regex matched an empty container even though the page delivers ${visibleWords} visible SSR words outside that node.`;
  } else if (
    classification === "Empty Client SPA Shell" &&
    naiveStripTagWords >= 60
  ) {
    explanation = `A naive tag-stripper counts ${naiveStripTagWords} words from inline scripts or <noscript> markup, hiding that actual visible body prose is only ${visibleWords} words.`;
  } else if (
    classification === "Empty Client SPA Shell" &&
    naiveEmptyMountVerdict === "EMPTY_SPA_SHELL"
  ) {
    explanation = `Both detectors agree: empty mount (${emptyMountMarkers.join(", ")}) with ${visibleWords} visible words in raw HTML and zero deferred SSR prose.`;
  } else {
    explanation = `Both detectors avoid an empty-mount false positive: ${visibleWords} visible words are present directly in the HTML body.`;
  }

  return {
    sourceLabel: options.sourceLabel || "raw-html",
    parserEngine,
    rawHtmlBytes,
    title: signals.title || "(untitled document)",
    metaDescription: signals.metaDescription,
    canonicalUrl: signals.canonicalUrl,
    visibleWords,
    visibleChars,
    visibleTextPreview,
    textToHtmlRatio,
    templateHiddenWords,
    templateHiddenPreview,
    noscriptWords,
    noscriptPreview,
    scripts: {
      totalCount: externalCount + inlineCount,
      externalCount,
      inlineCount,
      inlineBytes,
      externalTagBytes,
      totalFootprintBytes,
      externalSources,
    },
    hydration: {
      nextDataBytes,
      nuxtDataBytes,
      reactFlightBytes,
      reactFlightChunkCount,
      jsonLdBytes,
      totalHydrationBytes,
      hydrationExtractableWords,
      detectedFrameworks: Array.from(frameworkSet),
    },
    mounts: {
      containers,
      emptyMountMarkers,
      hasEmptyMount,
    },
    crawlerDirectives,
    detectorComparison: {
      naiveEmptyMountVerdict,
      naiveStripTagWords,
      streamingAwareVerdict: classification,
      falsePositiveDetected,
      explanation,
    },
    classification,
    classificationReasons: reasons,
  };
}

export async function auditHtml(
  html: string,
  options: AuditOptions = {},
): Promise<AuditReport> {
  const useHtmlRewriter =
    !options.forceFallbackParser && typeof HTMLRewriter === "function";

  if (useHtmlRewriter) {
    const signals = await extractSignalsWithHtmlRewriter(html);
    return buildAuditReport(html, signals, "HTMLRewriter", options);
  }

  const signals = extractSignalsFallback(html);
  return buildAuditReport(html, signals, "fallback-parser", options);
}

export function auditHtmlSync(
  html: string,
  options: AuditOptions = {},
): AuditReport {
  const signals = extractSignalsFallback(html);
  return buildAuditReport(html, signals, "fallback-parser", options);
}
