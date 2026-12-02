/**
 * Client hydration companion for /fixtures/hydration-heavy.
 * Reads the embedded __NEXT_DATA__ JSON payload and reports live rendered word count.
 */

/**
 * @param {string} text
 * @returns {number}
 */
function countWords(text) {
  const matches = text.match(/[A-Za-z0-9][A-Za-z0-9'_-]*/g);
  return matches ? matches.length : 0;
}

function hydrateFixture() {
  const statusEl = document.getElementById("hydration-status");
  const dataEl = document.getElementById("__NEXT_DATA__");
  if (statusEl && dataEl && dataEl.textContent) {
    try {
      const parsed = JSON.parse(dataEl.textContent);
      const revCount = parsed?.props?.pageProps?.revisions?.length ?? 0;
      statusEl.textContent = `Hydrated on Client (${revCount} serialized revisions in __NEXT_DATA__)`;
    } catch {
      statusEl.textContent = "Hydration JSON parse error";
    }
  }

  const main = document.querySelector("main");
  const renderedWords = countWords(main?.textContent || document.body?.textContent || "");
  if (window.parent !== window) {
    window.parent.postMessage(
      {
        type: "crawler-lab:fixture-rendered",
        fixture: "hydration-heavy",
        renderedWords,
      },
      window.location.origin,
    );
  }
}

hydrateFixture();
