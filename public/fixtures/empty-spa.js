/**
 * Client-side renderer for /fixtures/empty-spa.
 * Raw wire HTML ships an empty <div id="root"></div> (0 visible body words).
 * Once JavaScript executes in a browser, this script populates ~185 words of
 * structured feature documentation using createElement and textContent only.
 */

/**
 * @param {string} text
 * @returns {number}
 */
function countWords(text) {
  const matches = text.match(/[A-Za-z0-9][A-Za-z0-9'_-]*/g);
  return matches ? matches.length : 0;
}

/**
 * @param {string} tag
 * @param {string} [className]
 * @param {string} [text]
 * @returns {HTMLElement}
 */
function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (typeof text === "string") node.textContent = text;
  return node;
}

function renderClientSpa() {
  const root = document.getElementById("root");
  if (!root) return;
  root.replaceChildren();

  const shell = el("main", "fx-shell");
  const header = el("header", "fx-header");
  header.appendChild(
    el("span", "fx-badge fx-badge-danger", "Client-Rendered SPA · 0 Raw Wire Words"),
  );
  header.appendChild(
    el("h1", "", "CSS Gap Decorations — Chrome Platform Status (Feature 5157805733183488)"),
  );
  header.appendChild(
    el(
      "p",
      "fx-meta",
      "Assembled in-browser by /fixtures/empty-spa.js after initial HTML load",
    ),
  );

  const article = el("article", "fx-article");
  article.appendChild(el("h2", "", "Client-Populated Specification Overview"));
  article.appendChild(
    el(
      "p",
      "",
      "CSS Gap Decorations introduces row-rule, column-rule, rule-break, and rule-outset properties across CSS Grid, Flexbox, and Multi-column layouts. Developers can style interior grid gutters cleanly without adding extra structural divider elements to the document tree.",
    ),
  );
  article.appendChild(
    el("h2", "", "Why Non-Rendering Training Crawlers Miss This Page"),
  );
  article.appendChild(
    el(
      "p",
      "",
      "In an interactive browser tab, this specification reads identically to a server-rendered article. However, the raw HTTP HTML delivered over the wire contained only an empty root container and a module script reference. Verified training crawlers such as ClaudeBot, GPTBot, and Common Crawl CCBot fetch the initial HTML and sub-resources without executing JavaScript, leaving zero feature prose in the crawled record.",
    ),
  );
  article.appendChild(el("h2", "", "Measured Corpus Impact"));

  const list = el("ul");
  const bullets = [
    "In empirical URL recall tests, 31 client-rendered pages averaged 6% bare-URL recall compared with 55% across 60 server-rendered references.",
    "Across 1.04 million Common Crawl pages, 0.45% shipped an empty application mount shell, rising to 2.5% to 2.8% among top-10,000 domains.",
    "Server-rendering primary prose or maintaining a static HTML mirror closes the visibility gap for non-executing HTTP clients.",
  ];
  for (const item of bullets) {
    list.appendChild(el("li", "", item));
  }
  article.appendChild(list);

  shell.appendChild(header);
  shell.appendChild(article);
  root.appendChild(shell);

  const renderedWords = countWords(shell.textContent || "");
  if (window.parent !== window) {
    window.parent.postMessage(
      {
        type: "crawler-lab:fixture-rendered",
        fixture: "empty-spa",
        renderedWords,
      },
      window.location.origin,
    );
  }
}

renderClientSpa();
