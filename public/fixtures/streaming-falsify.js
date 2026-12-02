/**
 * Client boundary swap companion for /fixtures/streaming-falsify.
 * Mimics React streaming Suspense ($RC) by cloning <template hidden id="S:0">
 * into #root using DOM cloneNode(true) and replaceChildren.
 */

/**
 * @param {string} text
 * @returns {number}
 */
function countWords(text) {
  const matches = text.match(/[A-Za-z0-9][A-Za-z0-9'_-]*/g);
  return matches ? matches.length : 0;
}

function revealStreamedTemplate() {
  const root = document.getElementById("root");
  const template = document.getElementById("S:0");
  if (root && template instanceof HTMLTemplateElement) {
    const fragment = template.content.cloneNode(true);
    root.replaceChildren(fragment);
  }

  const renderedWords = countWords(root?.textContent || "");
  if (window.parent !== window) {
    window.parent.postMessage(
      {
        type: "crawler-lab:fixture-rendered",
        fixture: "streaming-falsify",
        renderedWords,
      },
      window.location.origin,
    );
  }
}

revealStreamedTemplate();
