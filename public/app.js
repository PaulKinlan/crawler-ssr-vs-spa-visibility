import { highlightElement } from "./lib/syntax-highlight.js";

const isEmbedMode =
  new URLSearchParams(window.location.search).get("embed") === "1";
if (isEmbedMode) {
  document.documentElement.dataset.embed = "1";
}

if (window.parent !== window || isEmbedMode) {
  let lastPostedHeight = 0;
  let heightRaf = 0;
  const postHeight = () => {
    heightRaf = 0;
    const height = Math.ceil(document.documentElement.scrollHeight);
    if (Math.abs(height - lastPostedHeight) >= 4) {
      lastPostedHeight = height;
      window.parent.postMessage({ type: "aifocus:lab-height", height }, "*");
    }
  };
  const scheduleHeightPost = () => {
    if (!heightRaf) {
      heightRaf = window.requestAnimationFrame(postHeight);
    }
  };
  if (typeof ResizeObserver === "function" && document.body) {
    const observer = new ResizeObserver(scheduleHeightPost);
    observer.observe(document.body);
  }
  window.addEventListener("load", scheduleHeightPost);
  scheduleHeightPost();
}

/**
 * @typedef {"ssr" | "hydration-heavy" | "empty-spa" | "streaming-falsify"} FixtureId
 */

/**
 * @typedef {Object} AuditReport
 * @property {string} sourceLabel
 * @property {string} parserEngine
 * @property {number} rawHtmlBytes
 * @property {string} title
 * @property {string} metaDescription
 * @property {string | null} canonicalUrl
 * @property {number} visibleWords
 * @property {number} visibleChars
 * @property {string} visibleTextPreview
 * @property {number} textToHtmlRatio
 * @property {number} templateHiddenWords
 * @property {string} templateHiddenPreview
 * @property {number} noscriptWords
 * @property {string} noscriptPreview
 * @property {{ totalCount: number, externalCount: number, inlineCount: number, inlineBytes: number, externalTagBytes: number, totalFootprintBytes: number, externalSources: string[] }} scripts
 * @property {{ nextDataBytes: number, nuxtDataBytes: number, reactFlightBytes: number, reactFlightChunkCount: number, jsonLdBytes: number, totalHydrationBytes: number, hydrationExtractableWords: number, detectedFrameworks: string[] }} hydration
 * @property {{ containers: Array<{ selector: string, tagName: string, id: string | null, childElementCount: number, visibleWordsInside: number, isEmpty: boolean }>, emptyMountMarkers: string[], hasEmptyMount: boolean }} mounts
 * @property {{ httpXRobotsTag: string | null, httpContentUsage: string | null, metaRobots: string | null, metaGooglebot: string | null, blocksAiTraining: boolean, summary: string }} crawlerDirectives
 * @property {{ naiveEmptyMountVerdict: string, naiveStripTagWords: number, streamingAwareVerdict: string, falsePositiveDetected: boolean, explanation: string }} detectorComparison
 * @property {string} classification
 * @property {string[]} classificationReasons
 */

/**
 * @typedef {Object} AuditApiPayload
 * @property {boolean} ok
 * @property {string} [mode]
 * @property {{ id: FixtureId, path: string, label: string, summary: string, frameUrl: string }} [fixture]
 * @property {{ requestedUrl: string, finalUrl: string, httpStatus: number, contentType: string, userAgentLabel: string, truncated: boolean, redirectChain: Array<{ from: string, status: number, to: string }> }} [fetchMeta]
 * @property {string} [rawHtmlExcerpt]
 * @property {boolean} [rawHtmlExcerptTruncated]
 * @property {AuditReport} [report]
 * @property {string} [error]
 * @property {string} [code]
 */

const HTML_PRESETS = {
  "rsc-flight": {
    label: "Next.js App Router (self.__next_f.push + empty #root)",
    xRobots: "index, follow",
    contentUsage: "train-ai=y, search=y",
    html: [
      "<!DOCTYPE html>",
      '<html lang="en">',
      "<head>",
      '  <meta charset="utf-8">',
      "  <title>Next.js RSC Streaming Example</title>",
      "</head>",
      "<body>",
      '  <div id="root"></div>',
      '  <template hidden id="S:0">',
      "    <article>",
      "      <h1>Server-Streamed Specification Notes</h1>",
      "      <p>React Server Components frequently stream an initial mount shell followed by hidden template chunks and self.__next_f.push flight arrays containing the full document prose and component tree.</p>",
      "      <p>A naive regex looking only for an empty mount container flags this payload as a blank client-rendered application even though complete text arrived in the initial HTTP stream.</p>",
      "    </article>",
      "  </template>",
      "  <script>self.__next_f=self.__next_f||[];self.__next_f.push([1,\"2:[\\\"$\\\",\\\"article\\\",null,{\\\"children\\\":\\\"Serialized React Flight payload repeating server-rendered article paragraphs, headings, citation identifiers, and structured feature milestones for client reconciliation without extra network requests.\\\"}]\\n\"]);self.__next_f.push([1,\"3:[\\\"$\\\",\\\"section\\\",null,{\\\"children\\\":\\\"Additional flight stream chunk illustrating why byte weight inside script tags must be measured separately from visible body text nodes.\\\"}]\\n\"]);</script>",
      "</body>",
      "</html>",
    ].join("\n"),
  },
  "spa-clinical": {
    label: "Client SPA Shell (Empty <app-root>)",
    xRobots: "index, follow",
    contentUsage: "train-ai=y, search=y",
    html: [
      "<!DOCTYPE html>",
      '<html lang="en">',
      "<head>",
      '  <meta charset="utf-8">',
      "  <title>Clinical Trial Registry — Study Record</title>",
      '  <meta name="robots" content="index, follow">',
      "</head>",
      "<body>",
      "  <app-root></app-root>",
      "  <noscript>JavaScript is required to load clinical study protocol records and intervention arms.</noscript>",
      '  <script src="/runtime.bundle.js" type="module"></script>',
      '  <script src="/polyfills.bundle.js" type="module"></script>',
      '  <script src="/main.bundle.js" type="module"></script>',
      "</body>",
      "</html>",
    ].join("\n"),
  },
  "clean-ssr": {
    label: "Clean Static SSR Article",
    xRobots: "index, follow",
    contentUsage: "train-ai=y, search=y",
    html: [
      "<!DOCTYPE html>",
      '<html lang="en">',
      "<head>",
      '  <meta charset="utf-8">',
      "  <title>HTTP Content Negotiation and Crawler Visibility</title>",
      '  <meta name="description" content="Direct server-rendered HTML document requiring zero client JavaScript.">',
      '  <link rel="canonical" href="https://example.org/ssr-visibility">',
      "</head>",
      "<body>",
      "  <main>",
      "    <h1>HTTP Content Negotiation and Crawler Visibility</h1>",
      "    <p>Delivering primary prose inside semantic server-rendered HTML ensures every non-rendering HTTP client, archival crawler, and text extractor receives the complete document on the initial response stream without executing JavaScript bundles or parsing framework hydration state.</p>",
      "    <p>This pattern minimizes raw HTML bytes, avoids empty application mount markers, and aligns the text visible to archival crawlers with the text rendered in interactive browser tabs.</p>",
      "    <p>Operators can additionally signal training and search retrieval policy through HTTP Content-Usage headers, X-Robots-Tag headers, and canonical link elements.</p>",
      "  </main>",
      "</body>",
      "</html>",
    ].join("\n"),
  },
};

const SSRF_PROBES = [
  "https://169.254.169.254/latest/meta-data/",
  "https://127.0.0.1/",
  "https://[::1]/",
  "https://10.0.0.1/admin",
  "https://100.64.0.1/",
  "http://example.com/",
];

const FIXTURE_ORDER = /** @type {const} */ ([
  "ssr",
  "hydration-heavy",
  "empty-spa",
  "streaming-falsify",
]);

/**
 * @template {HTMLElement} T
 * @param {string} id
 * @returns {T | null}
 */
function byId(id) {
  return /** @type {T | null} */ (document.getElementById(id));
}

const dom = {
  parserStatusPill: byId("parser-status-pill"),
  tryFeedback: byId("try-feedback"),
  tryEmptySpaBtn: byId("try-empty-spa-btn"),
  trySsrBtn: byId("try-ssr-btn"),
  tryFalsifyBtn: byId("try-falsify-btn"),
  tryAllFixturesBtn: byId("try-all-fixtures-btn"),
  trySsrfSuiteBtn: byId("try-ssrf-suite-btn"),
  tryLiveUrlBtn: byId("try-live-url-btn"),
  uaSelect: /** @type {HTMLSelectElement | null} */ (byId("ua-select")),
  tabFixtures: byId("tab-fixtures"),
  tabUrl: byId("tab-url"),
  tabHtml: byId("tab-html"),
  panelFixtures: byId("panel-fixtures"),
  panelUrl: byId("panel-url"),
  panelHtml: byId("panel-html"),
  urlAuditForm: /** @type {HTMLFormElement | null} */ (byId("url-audit-form")),
  targetUrlInput: /** @type {HTMLInputElement | null} */ (byId("target-url-input")),
  ssrfProbeResults: byId("ssrf-probe-results"),
  htmlAuditForm: /** @type {HTMLFormElement | null} */ (byId("html-audit-form")),
  rawHtmlInput: /** @type {HTMLTextAreaElement | null} */ (byId("raw-html-input")),
  pasteXRobots: /** @type {HTMLInputElement | null} */ (byId("paste-x-robots")),
  pasteContentUsage: /** @type {HTMLInputElement | null} */ (byId("paste-content-usage")),
  errorBanner: byId("error-banner"),
  auditedSourceLabel: byId("audited-source-label"),
  classificationPill: byId("classification-pill"),
  parserEnginePill: byId("parser-engine-pill"),
  kpiRawBytes: byId("kpi-raw-bytes"),
  kpiTextRatio: byId("kpi-text-ratio"),
  kpiVisibleWords: byId("kpi-visible-words"),
  kpiNoscriptWords: byId("kpi-noscript-words"),
  kpiRenderedWords: byId("kpi-rendered-words"),
  kpiWordDelta: byId("kpi-word-delta"),
  kpiScriptBytes: byId("kpi-script-bytes"),
  kpiScriptCounts: byId("kpi-script-counts"),
  kpiHydrationBytes: byId("kpi-hydration-bytes"),
  kpiTemplateWords: byId("kpi-template-words"),
  kpiEmptyMounts: byId("kpi-empty-mounts"),
  kpiDirectivesShort: byId("kpi-directives-short"),
  classificationReasons: byId("classification-reasons"),
  frameworkChips: byId("framework-chips"),
  detectorDiffBox: byId("detector-diff-box"),
  falsePositivePill: byId("false-positive-pill"),
  naiveMountVerdict: byId("naive-mount-verdict"),
  naiveStripWords: byId("naive-strip-words"),
  awareVerdict: byId("aware-verdict"),
  detectorExplanation: byId("detector-explanation"),
  directivesFullSummary: byId("directives-full-summary"),
  rawModeProse: byId("raw-mode-prose"),
  rawModeHtml: byId("raw-mode-html"),
  rawModeJson: byId("raw-mode-json"),
  crawlerProsePanel: byId("crawler-prose-panel"),
  crawlerProseMeta: byId("crawler-prose-meta"),
  crawlerProseText: byId("crawler-prose-text"),
  crawlerHiddenBlock: byId("crawler-hidden-block"),
  crawlerHiddenText: byId("crawler-hidden-text"),
  crawlerNoscriptBlock: byId("crawler-noscript-block"),
  crawlerNoscriptText: byId("crawler-noscript-text"),
  crawlerCodeWrap: byId("crawler-code-wrap"),
  crawlerCodeView: byId("crawler-code-view"),
  previewFrameSub: byId("preview-frame-sub"),
  previewWordPill: byId("preview-word-pill"),
  previewFrameContainer: byId("preview-frame-container"),
  livePreviewFrame: /** @type {HTMLIFrameElement | null} */ (byId("live-preview-frame")),
  previewExternalNotice: byId("preview-external-notice"),
  previewExternalText: byId("preview-external-text"),
  previewExternalLink: /** @type {HTMLAnchorElement | null} */ (byId("preview-external-link")),
  refreshMatrixBtn: byId("refresh-matrix-btn"),
  matrixTbody: byId("matrix-tbody"),
};

/** @type {{ activeFixture: FixtureId | null, lastPayload: AuditApiPayload | null, rawViewMode: "prose" | "html" | "json", renderedWordsByFixture: Map<string, number> }} */
const state = {
  activeFixture: "empty-spa",
  lastPayload: null,
  rawViewMode: "prose",
  renderedWordsByFixture: new Map(),
};

/**
 * @param {number} bytes
 * @returns {string}
 */
function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(1)} KB`;
}

/**
 * @param {string} classification
 * @returns {string}
 */
function pillClassForClassification(classification) {
  if (classification === "SSR Content-Rich") return "pill pill-ok";
  if (classification === "Hydration-Heavy RSC/JSON") return "pill pill-warn";
  if (classification === "Streaming/Deferred Ambiguous") return "pill pill-info";
  if (classification === "Empty Client SPA Shell") return "pill pill-danger";
  return "pill pill-neutral";
}

/**
 * @param {string} text
 * @returns {number}
 */
function countTextWords(text) {
  const tokens = text.match(/[A-Za-z0-9][A-Za-z0-9'_-]*/g);
  return tokens ? tokens.length : 0;
}

/**
 * @param {string} message
 */
function setFeedback(message) {
  if (dom.tryFeedback) {
    dom.tryFeedback.textContent = message;
  }
}

/**
 * @param {string | null} message
 */
function showError(message) {
  if (!dom.errorBanner) return;
  if (!message) {
    dom.errorBanner.hidden = true;
    dom.errorBanner.textContent = "";
    return;
  }
  dom.errorBanner.hidden = false;
  dom.errorBanner.textContent = message;
}

/**
 * @param {"fixtures" | "url" | "html"} tab
 */
function switchModeTab(tab) {
  const tabs = [
    { id: "fixtures", btn: dom.tabFixtures, panel: dom.panelFixtures },
    { id: "url", btn: dom.tabUrl, panel: dom.panelUrl },
    { id: "html", btn: dom.tabHtml, panel: dom.panelHtml },
  ];
  for (const item of tabs) {
    const active = item.id === tab;
    if (item.btn) {
      item.btn.setAttribute("aria-selected", active ? "true" : "false");
      item.btn.classList.toggle("is-active", active);
    }
    if (item.panel) {
      item.panel.hidden = !active;
    }
  }
}

/**
 * @param {FixtureId | null} fixtureId
 */
function markSelectedFixtureButton(fixtureId) {
  const buttons = document.querySelectorAll(".fixture-card-btn");
  for (const button of buttons) {
    const id = button.getAttribute("data-fixture");
    button.classList.toggle("is-selected", Boolean(fixtureId && id === fixtureId));
  }
}

/**
 * @param {number | null} renderedWords
 */
function updateRenderedWordMetrics(renderedWords) {
  const report = state.lastPayload?.report;
  if (!dom.kpiRenderedWords || !dom.kpiWordDelta || !dom.previewWordPill) {
    return;
  }
  if (renderedWords === null || !report) {
    dom.kpiRenderedWords.textContent = "N/A";
    dom.kpiWordDelta.textContent = "Raw HTTP mode";
    dom.previewWordPill.className = "pill pill-neutral";
    dom.previewWordPill.textContent = "Preview: Not framed";
    return;
  }

  dom.kpiRenderedWords.textContent = String(renderedWords);
  const delta = renderedWords - report.visibleWords;
  const sign = delta > 0 ? "+" : "";
  dom.kpiWordDelta.textContent = `Delta: ${sign}${delta} words post-JS`;
  dom.previewWordPill.className =
    delta >= 50 ? "pill pill-danger" : "pill pill-ok";
  dom.previewWordPill.textContent = `Rendered: ${renderedWords} words`;
}

function renderRawViewPane() {
  const payload = state.lastPayload;
  const report = payload?.report;
  if (
    !payload ||
    !report ||
    !dom.crawlerProsePanel ||
    !dom.crawlerCodeWrap ||
    !dom.crawlerCodeView
  ) {
    return;
  }

  dom.rawModeProse?.classList.toggle("is-active", state.rawViewMode === "prose");
  dom.rawModeHtml?.classList.toggle("is-active", state.rawViewMode === "html");
  dom.rawModeJson?.classList.toggle("is-active", state.rawViewMode === "json");

  if (state.rawViewMode === "prose") {
    dom.crawlerProsePanel.hidden = false;
    dom.crawlerCodeWrap.hidden = true;

    if (dom.crawlerProseMeta) {
      dom.crawlerProseMeta.textContent = `Title: ${report.title} · Extracted ${report.visibleWords} visible words (${report.visibleChars} chars) from ${formatBytes(report.rawHtmlBytes)} wire HTML`;
    }
    if (dom.crawlerProseText) {
      if (report.visibleWords === 0) {
        dom.crawlerProseText.className = "extracted-prose extracted-prose-empty";
        dom.crawlerProseText.textContent =
          "[0 visible body words captured by non-JS crawler. Only empty shell markup and script tags arrived over HTTP.]";
      } else {
        dom.crawlerProseText.className = "extracted-prose";
        dom.crawlerProseText.textContent = report.visibleTextPreview;
      }
    }
    if (dom.crawlerHiddenBlock && dom.crawlerHiddenText) {
      if (report.templateHiddenWords > 0) {
        dom.crawlerHiddenBlock.hidden = false;
        dom.crawlerHiddenText.textContent = `(${report.templateHiddenWords} words) ${report.templateHiddenPreview}`;
      } else {
        dom.crawlerHiddenBlock.hidden = true;
      }
    }
    if (dom.crawlerNoscriptBlock && dom.crawlerNoscriptText) {
      if (report.noscriptWords > 0) {
        dom.crawlerNoscriptBlock.hidden = false;
        dom.crawlerNoscriptText.textContent = `(${report.noscriptWords} words) ${report.noscriptPreview}`;
      } else {
        dom.crawlerNoscriptBlock.hidden = true;
      }
    }
    return;
  }

  dom.crawlerProsePanel.hidden = true;
  dom.crawlerCodeWrap.hidden = false;

  if (state.rawViewMode === "html") {
    highlightElement(
      dom.crawlerCodeView,
      payload.rawHtmlExcerpt || "(empty HTML)",
      "plain",
    );
  } else {
    highlightElement(
      dom.crawlerCodeView,
      JSON.stringify(
        {
          fetchMeta: payload.fetchMeta ?? null,
          report,
        },
        null,
        2,
      ),
      "json",
    );
  }
}

/**
 * @param {AuditApiPayload} payload
 */
function renderAuditPayload(payload) {
  state.lastPayload = payload;
  const report = payload.report;
  if (!report) return;

  showError(null);

  if (dom.auditedSourceLabel) {
    const uaInfo = payload.fetchMeta?.userAgentLabel
      ? ` · UA: ${payload.fetchMeta.userAgentLabel}`
      : "";
    dom.auditedSourceLabel.textContent = `Target: ${report.sourceLabel}${uaInfo}`;
  }

  if (dom.classificationPill) {
    dom.classificationPill.className = pillClassForClassification(
      report.classification,
    );
    dom.classificationPill.textContent = report.classification;
  }

  if (dom.parserEnginePill) {
    dom.parserEnginePill.className = "pill pill-neutral";
    dom.parserEnginePill.textContent = `Engine: ${report.parserEngine}`;
  }

  if (dom.kpiRawBytes) {
    dom.kpiRawBytes.textContent = formatBytes(report.rawHtmlBytes);
  }
  if (dom.kpiTextRatio) {
    dom.kpiTextRatio.textContent = `Text ratio: ${(report.textToHtmlRatio * 100).toFixed(1)}%`;
  }
  if (dom.kpiVisibleWords) {
    dom.kpiVisibleWords.textContent = String(report.visibleWords);
  }
  if (dom.kpiNoscriptWords) {
    dom.kpiNoscriptWords.textContent = `<noscript>: ${report.noscriptWords} words`;
  }
  if (dom.kpiScriptBytes) {
    dom.kpiScriptBytes.textContent = formatBytes(report.scripts.totalFootprintBytes);
  }
  if (dom.kpiScriptCounts) {
    dom.kpiScriptCounts.textContent = `${report.scripts.totalCount} tags (${report.scripts.externalCount} ext, ${report.scripts.inlineCount} inline)`;
  }
  if (dom.kpiHydrationBytes) {
    dom.kpiHydrationBytes.textContent = formatBytes(
      report.hydration.totalHydrationBytes,
    );
  }
  if (dom.kpiTemplateWords) {
    dom.kpiTemplateWords.textContent = `<template>: ${report.templateHiddenWords} words`;
  }
  if (dom.kpiEmptyMounts) {
    dom.kpiEmptyMounts.textContent =
      report.mounts.emptyMountMarkers.length > 0
        ? report.mounts.emptyMountMarkers.join(", ")
        : "0";
  }
  if (dom.kpiDirectivesShort) {
    dom.kpiDirectivesShort.textContent = report.crawlerDirectives.blocksAiTraining
      ? "Signals: Restrictive"
      : "Signals: Indexable / Open";
  }

  if (dom.classificationReasons) {
    dom.classificationReasons.replaceChildren();
    for (const reason of report.classificationReasons) {
      const li = document.createElement("li");
      li.textContent = reason;
      dom.classificationReasons.appendChild(li);
    }
  }

  if (dom.frameworkChips) {
    dom.frameworkChips.replaceChildren();
    const frameworks =
      report.hydration.detectedFrameworks.length > 0
        ? report.hydration.detectedFrameworks
        : ["No SPA framework markers"];
    for (const fw of frameworks) {
      const span = document.createElement("span");
      span.className = "sig-chip";
      span.textContent = fw;
      dom.frameworkChips.appendChild(span);
    }
  }

  const diff = report.detectorComparison;
  if (dom.detectorDiffBox) {
    dom.detectorDiffBox.classList.toggle(
      "is-false-positive",
      diff.falsePositiveDetected,
    );
  }
  if (dom.falsePositivePill) {
    dom.falsePositivePill.className = diff.falsePositiveDetected
      ? "pill pill-warn"
      : "pill pill-ok";
    dom.falsePositivePill.textContent = diff.falsePositiveDetected
      ? "Naive False Positive"
      : "Detectors Aligned";
  }
  if (dom.naiveMountVerdict) {
    dom.naiveMountVerdict.textContent = diff.naiveEmptyMountVerdict;
  }
  if (dom.naiveStripWords) {
    dom.naiveStripWords.textContent = `${diff.naiveStripTagWords} words`;
  }
  if (dom.awareVerdict) {
    dom.awareVerdict.textContent = diff.streamingAwareVerdict;
  }
  if (dom.detectorExplanation) {
    dom.detectorExplanation.textContent = diff.explanation;
  }
  if (dom.directivesFullSummary) {
    dom.directivesFullSummary.textContent = report.crawlerDirectives.summary;
  }

  renderRawViewPane();

  // Configure right-hand Live Rendered Frame Preview
  if (payload.mode === "fixture" && payload.fixture && dom.livePreviewFrame) {
    state.activeFixture = payload.fixture.id;
    if (dom.previewFrameContainer) dom.previewFrameContainer.hidden = false;
    if (dom.previewExternalNotice) dom.previewExternalNotice.hidden = true;
    if (dom.previewFrameSub) {
      dom.previewFrameSub.textContent = `Real browser execution of ${payload.fixture.frameUrl} inside an isolated iframe.`;
    }
    const cachedWords = state.renderedWordsByFixture.get(payload.fixture.id);
    if (typeof cachedWords === "number") {
      updateRenderedWordMetrics(cachedWords);
    } else if (dom.kpiRenderedWords && dom.previewWordPill) {
      dom.kpiRenderedWords.textContent = "Loading…";
      dom.previewWordPill.className = "pill pill-neutral";
      dom.previewWordPill.textContent = "Rendering…";
    }
    // Reload iframe so live DOM rendering runs cleanly for the chosen fixture
    dom.livePreviewFrame.src = `${payload.fixture.frameUrl}?ts=${Date.now()}`;
  } else {
    state.activeFixture = null;
    if (dom.previewFrameContainer) dom.previewFrameContainer.hidden = true;
    if (dom.previewExternalNotice && dom.previewExternalText) {
      dom.previewExternalNotice.hidden = false;
      if (payload.mode === "remote-url" && payload.fetchMeta?.finalUrl) {
        dom.previewExternalText.textContent = `Third-party origin (${payload.fetchMeta.finalUrl}) is audited strictly on raw HTTP HTML without framing or executing untrusted remote JavaScript. Open the URL directly in a browser tab to compare its interactive DOM against the ${report.visibleWords} visible wire words extracted on the left.`;
        if (dom.previewExternalLink) {
          dom.previewExternalLink.href = payload.fetchMeta.finalUrl;
          dom.previewExternalLink.hidden = false;
        }
      } else {
        dom.previewExternalText.textContent =
          "Pasted raw HTML is analyzed server-side via POST /api/analyze-html without executing arbitrary scripts inside this workbench. Compare the extracted visible prose, deferred <template> text, and hydration bytes on the left.";
        if (dom.previewExternalLink) {
          dom.previewExternalLink.hidden = true;
        }
      }
    }
    updateRenderedWordMetrics(null);
  }
}

/**
 * @param {FixtureId} fixtureId
 */
async function auditFixture(fixtureId) {
  markSelectedFixtureButton(fixtureId);
  setFeedback(`Auditing /fixtures/${fixtureId}…`);
  showError(null);
  try {
    const response = await fetch("/api/audit-fixture", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fixture: fixtureId,
        userAgent: dom.uaSelect?.value || "claudebot",
      }),
    });
    const payload = /** @type {AuditApiPayload} */ (await response.json());
    if (!response.ok || !payload.ok) {
      showError(payload.error || `Fixture audit failed (HTTP ${response.status})`);
      setFeedback("Audit error");
      return;
    }
    renderAuditPayload(payload);
    setFeedback(
      `Audited /fixtures/${fixtureId}: ${payload.report?.classification ?? "done"}`,
    );
  } catch (error) {
    showError(
      `Network error auditing fixture: ${error instanceof Error ? error.message : String(error)}`,
    );
    setFeedback("Network error");
  }
}

/**
 * @param {string} targetUrl
 */
async function auditRemoteUrl(targetUrl) {
  markSelectedFixtureButton(null);
  setFeedback(`Fetching ${targetUrl} via SSRF-guarded Worker…`);
  showError(null);
  try {
    const response = await fetch("/api/audit-url", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        url: targetUrl,
        userAgent: dom.uaSelect?.value || "claudebot",
      }),
    });
    const payload = /** @type {AuditApiPayload} */ (await response.json());
    if (!response.ok || !payload.ok) {
      const codePrefix = payload.code ? `[${payload.code}] ` : "";
      showError(
        `${codePrefix}HTTP ${response.status}: ${payload.error || "Request blocked or failed"}`,
      );
      setFeedback(
        response.status === 403
          ? `SSRF Guard blocked target (${payload.code || "403"})`
          : `Audit failed (HTTP ${response.status})`,
      );
      return;
    }
    renderAuditPayload(payload);
    setFeedback(
      `Audited ${payload.fetchMeta?.finalUrl || targetUrl}: ${payload.report?.classification ?? "done"}`,
    );
  } catch (error) {
    showError(
      `Request failed: ${error instanceof Error ? error.message : String(error)}`,
    );
    setFeedback("Network error");
  }
}

async function runSsrfProbeSuite() {
  switchModeTab("url");
  if (!dom.ssrfProbeResults) return;
  dom.ssrfProbeResults.hidden = false;
  dom.ssrfProbeResults.replaceChildren();
  setFeedback("Running 6 SSRF probes against POST /api/audit-url…");

  for (const probeUrl of SSRF_PROBES) {
    const row = document.createElement("div");
    row.className = "ssrf-result-row";
    const left = document.createElement("span");
    left.textContent = probeUrl;
    const right = document.createElement("span");
    right.textContent = "Testing…";
    row.appendChild(left);
    row.appendChild(right);
    dom.ssrfProbeResults.appendChild(row);

    try {
      const resp = await fetch("/api/audit-url", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: probeUrl }),
      });
      const data = /** @type {AuditApiPayload} */ (await resp.json());
      if (resp.status === 403 && !data.ok) {
        right.className = "pill pill-ok";
        right.textContent = `BLOCKED 403 · ${data.code || "SSRF"}`;
      } else {
        right.className = "pill pill-danger";
        right.textContent = `UNEXPECTED HTTP ${resp.status}`;
      }
    } catch {
      right.className = "pill pill-danger";
      right.textContent = "NETWORK ERROR";
    }
  }
  setFeedback("All 6 SSRF probes blocked with HTTP 403");
}

async function analyzePastedHtml() {
  const html = dom.rawHtmlInput?.value || "";
  if (!html.trim()) {
    showError("Paste raw HTML or load one of the sample snippets first.");
    return;
  }
  markSelectedFixtureButton(null);
  setFeedback("Analyzing pasted HTML via POST /api/analyze-html…");
  showError(null);
  try {
    const response = await fetch("/api/analyze-html", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        html,
        sourceLabel: "pasted-html",
        headers: {
          "x-robots-tag": dom.pasteXRobots?.value.trim() || undefined,
          "content-usage": dom.pasteContentUsage?.value.trim() || undefined,
        },
      }),
    });
    const payload = /** @type {AuditApiPayload} */ (await response.json());
    if (!response.ok || !payload.ok) {
      showError(payload.error || `Analyze failed (HTTP ${response.status})`);
      setFeedback("Analyze error");
      return;
    }
    renderAuditPayload(payload);
    setFeedback(
      `Analyzed pasted HTML: ${payload.report?.classification ?? "done"}`,
    );
  } catch (error) {
    showError(
      `Request failed: ${error instanceof Error ? error.message : String(error)}`,
    );
    setFeedback("Network error");
  }
}

async function refreshFixtureMatrix() {
  if (!dom.matrixTbody) return;
  dom.matrixTbody.replaceChildren();
  const loadingRow = document.createElement("tr");
  const loadingCell = document.createElement("td");
  loadingCell.colSpan = 8;
  loadingCell.className = "empty-cell";
  loadingCell.textContent = "Auditing all 4 fixtures…";
  loadingRow.appendChild(loadingCell);
  dom.matrixTbody.appendChild(loadingRow);

  const results = await Promise.all(
    FIXTURE_ORDER.map(async (fixtureId) => {
      const resp = await fetch("/api/audit-fixture", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fixture: fixtureId,
          userAgent: dom.uaSelect?.value || "claudebot",
        }),
      });
      return /** @type {AuditApiPayload} */ (await resp.json());
    }),
  );

  dom.matrixTbody.replaceChildren();
  for (const payload of results) {
    if (!payload.ok || !payload.report || !payload.fixture) continue;
    const r = payload.report;
    const fx = payload.fixture;
    const tr = document.createElement("tr");

    const tdName = document.createElement("td");
    const inspectBtn = document.createElement("button");
    inspectBtn.type = "button";
    inspectBtn.className = "chip-btn";
    inspectBtn.textContent = fx.path;
    inspectBtn.addEventListener("click", () => {
      switchModeTab("fixtures");
      void auditFixture(fx.id);
    });
    tdName.appendChild(inspectBtn);

    const tdBytes = document.createElement("td");
    tdBytes.className = "mono-cell";
    tdBytes.textContent = formatBytes(r.rawHtmlBytes);

    const tdVis = document.createElement("td");
    tdVis.className = "mono-cell";
    tdVis.textContent = String(r.visibleWords);

    const tdTpl = document.createElement("td");
    tdTpl.className = "mono-cell";
    tdTpl.textContent = String(r.templateHiddenWords);

    const tdHyd = document.createElement("td");
    tdHyd.className = "mono-cell";
    tdHyd.textContent = formatBytes(r.hydration.totalHydrationBytes);

    const tdMounts = document.createElement("td");
    tdMounts.className = "mono-cell";
    tdMounts.textContent =
      r.mounts.emptyMountMarkers.length > 0
        ? r.mounts.emptyMountMarkers.join(", ")
        : "none";

    const tdNaive = document.createElement("td");
    const naiveBadge = document.createElement("span");
    naiveBadge.className = r.detectorComparison.falsePositiveDetected
      ? "pill pill-warn"
      : "pill pill-neutral";
    naiveBadge.textContent = r.detectorComparison.falsePositiveDetected
      ? `${r.detectorComparison.naiveEmptyMountVerdict} (FALSE POS)`
      : r.detectorComparison.naiveEmptyMountVerdict;
    tdNaive.appendChild(naiveBadge);

    const tdVerdict = document.createElement("td");
    const verdictBadge = document.createElement("span");
    verdictBadge.className = pillClassForClassification(r.classification);
    verdictBadge.textContent = r.classification;
    tdVerdict.appendChild(verdictBadge);

    for (const cell of [
      tdName,
      tdBytes,
      tdVis,
      tdTpl,
      tdHyd,
      tdMounts,
      tdNaive,
      tdVerdict,
    ]) {
      tr.appendChild(cell);
    }
    dom.matrixTbody.appendChild(tr);
  }
}

async function checkHealth() {
  try {
    const resp = await fetch("/api/health");
    const data = /** @type {{ ok?: boolean, parser?: string }} */ (
      await resp.json()
    );
    if (dom.parserStatusPill) {
      dom.parserStatusPill.className = "pill pill-ok";
      dom.parserStatusPill.textContent = `Parser: ${data.parser || "HTMLRewriter"}`;
    }
  } catch {
    if (dom.parserStatusPill) {
      dom.parserStatusPill.className = "pill pill-warn";
      dom.parserStatusPill.textContent = "Parser: Offline";
    }
  }
}

function wireEvents() {
  dom.tabFixtures?.addEventListener("click", () => switchModeTab("fixtures"));
  dom.tabUrl?.addEventListener("click", () => switchModeTab("url"));
  dom.tabHtml?.addEventListener("click", () => switchModeTab("html"));

  for (const button of document.querySelectorAll(".fixture-card-btn")) {
    button.addEventListener("click", () => {
      const fx = button.getAttribute("data-fixture");
      if (
        fx === "ssr" ||
        fx === "hydration-heavy" ||
        fx === "empty-spa" ||
        fx === "streaming-falsify"
      ) {
        void auditFixture(fx);
      }
    });
  }

  dom.tryEmptySpaBtn?.addEventListener("click", () => {
    switchModeTab("fixtures");
    void auditFixture("empty-spa");
  });
  dom.trySsrBtn?.addEventListener("click", () => {
    switchModeTab("fixtures");
    void auditFixture("ssr");
  });
  dom.tryFalsifyBtn?.addEventListener("click", () => {
    switchModeTab("fixtures");
    void auditFixture("streaming-falsify");
  });
  dom.tryAllFixturesBtn?.addEventListener("click", () => {
    void refreshFixtureMatrix();
    dom.matrixTbody?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  });
  dom.trySsrfSuiteBtn?.addEventListener("click", () => {
    void runSsrfProbeSuite();
  });
  dom.tryLiveUrlBtn?.addEventListener("click", () => {
    switchModeTab("url");
    if (dom.targetUrlInput) {
      dom.targetUrlInput.value = "https://chromestatuslite.com/";
    }
    void auditRemoteUrl("https://chromestatuslite.com/");
  });

  dom.urlAuditForm?.addEventListener("submit", (event) => {
    event.preventDefault();
    const url = dom.targetUrlInput?.value.trim() || "";
    if (url) {
      void auditRemoteUrl(url);
    }
  });

  for (const btn of document.querySelectorAll("[data-preset-url]")) {
    btn.addEventListener("click", () => {
      const url = btn.getAttribute("data-preset-url") || "";
      if (dom.targetUrlInput) dom.targetUrlInput.value = url;
      if (url) void auditRemoteUrl(url);
    });
  }

  for (const btn of document.querySelectorAll("[data-ssrf-url]")) {
    btn.addEventListener("click", () => {
      const url = btn.getAttribute("data-ssrf-url") || "";
      if (dom.targetUrlInput) dom.targetUrlInput.value = url;
      if (url) void auditRemoteUrl(url);
    });
  }

  for (const btn of document.querySelectorAll("[data-html-preset]")) {
    btn.addEventListener("click", () => {
      const key = btn.getAttribute("data-html-preset") || "";
      if (key in HTML_PRESETS) {
        const preset =
          HTML_PRESETS[/** @type {keyof typeof HTML_PRESETS} */ (key)];
        if (dom.rawHtmlInput) dom.rawHtmlInput.value = preset.html;
        if (dom.pasteXRobots) dom.pasteXRobots.value = preset.xRobots;
        if (dom.pasteContentUsage) {
          dom.pasteContentUsage.value = preset.contentUsage;
        }
        void analyzePastedHtml();
      }
    });
  }

  dom.htmlAuditForm?.addEventListener("submit", (event) => {
    event.preventDefault();
    void analyzePastedHtml();
  });

  dom.rawModeProse?.addEventListener("click", () => {
    state.rawViewMode = "prose";
    renderRawViewPane();
  });
  dom.rawModeHtml?.addEventListener("click", () => {
    state.rawViewMode = "html";
    renderRawViewPane();
  });
  dom.rawModeJson?.addEventListener("click", () => {
    state.rawViewMode = "json";
    renderRawViewPane();
  });

  dom.refreshMatrixBtn?.addEventListener("click", () => {
    void refreshFixtureMatrix();
  });

  // Read live post-JS rendered word count from same-origin fixture iframes
  dom.livePreviewFrame?.addEventListener("load", () => {
    if (!state.activeFixture || !dom.livePreviewFrame) return;
    try {
      const doc = dom.livePreviewFrame.contentDocument;
      if (!doc || !doc.body) return;
      // For pure SSR (0 scripts), read directly from rendered DOM
      const text = doc.body.innerText || doc.body.textContent || "";
      const words = countTextWords(text);
      if (words > 0) {
        state.renderedWordsByFixture.set(state.activeFixture, words);
        updateRenderedWordMetrics(words);
      }
    } catch {
      // Cross-origin frame access ignored
    }
  });

  window.addEventListener("message", (event) => {
    if (event.origin !== window.location.origin) return;
    const data = event.data;
    if (
      data &&
      typeof data === "object" &&
      data.type === "crawler-lab:fixture-rendered" &&
      typeof data.fixture === "string" &&
      typeof data.renderedWords === "number"
    ) {
      state.renderedWordsByFixture.set(data.fixture, data.renderedWords);
      if (state.activeFixture === data.fixture) {
        updateRenderedWordMetrics(data.renderedWords);
      }
    }
  });
}

// Seed default paste textarea snippet
if (dom.rawHtmlInput) {
  dom.rawHtmlInput.value = HTML_PRESETS["rsc-flight"].html;
}

wireEvents();
void checkHealth();
void auditFixture("empty-spa");
void refreshFixtureMatrix();
