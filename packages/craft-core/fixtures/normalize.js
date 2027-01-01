/**
 * Brings rendered HTML into the form of the `.html` fixtures: attributes
 * sorted, framework markers (`data-v-*`, `data-hk`, comments) and empty
 * `class` dropped, `style` unspaced, text and attribute values escaped,
 * whitespace a browser does not show removed: at the end of a block and
 * between block elements. Spaces next to inline content and inside `pre` and
 * `textarea` are kept.
 * Lost, so not compared: text outside any element at the top level and every
 * space inside a `style` value.
 * Needs a DOM (`document`), e.g. happy-dom or jsdom.
 */
const escape = (s) =>
  s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

// HTML whitespace only: `\s` and `trim()` would also take non-breaking spaces.
const isBlank = (s) => /^[ \t\n\r\f]*$/.test(s);
const trimTrailing = (s) => s.replace(/[ \t\n\r\f]+$/, "");

const BLOCKS = new Set(
  ("address article aside blockquote caption dd details dialog div dl dt fieldset " +
    "figcaption figure footer form h1 h2 h3 h4 h5 h6 header hr li main nav ol p pre " +
    "section summary table tbody td tfoot th thead tr ul").split(" "),
);

const isBlock = (el) => BLOCKS.has(el.tagName.toLowerCase());

// Whether a block starts or ends next to `node` on that side, looking past
// comments and blank text and out of enclosing inline elements.
const atBlockEdge = (node, side, root) => {
  for (let n = node; n !== root; n = n.parentNode) {
    for (let s = n[side]; s; s = s[side]) {
      if (s.nodeType === 1) return isBlock(s);
      if (s.nodeType === 3 && !isBlank(s.textContent)) return false;
    }
    if (n.parentNode === root || isBlock(n.parentNode)) return true;
  }
  return true;
};

const shownText = (node, root) => {
  const text = node.textContent || "";
  if (node.parentNode.closest("pre,textarea")) return text;
  const endsBlock = atBlockEdge(node, "nextSibling", root);
  if (!isBlank(text)) return endsBlock ? trimTrailing(text) : text;
  return endsBlock || atBlockEdge(node, "previousSibling", root) ? "" : text;
};

export const normalize = (html) => {
  const container = globalThis.document.createElement("div");
  container.innerHTML = html;
  const walk = (el) => {
    const tag = el.tagName.toLowerCase();
    const attrs = [...el.attributes]
      .filter(
        (a) =>
          !a.name.startsWith("data-v-") &&
          a.name !== "data-hk" &&
          !(a.name === "class" && !a.value),
      )
      .map((a) => [
        a.name,
        a.name === "style" ? a.value.replace(/[ \t\n\r\f]+/g, "").replace(/;?$/, ";") : a.value,
      ])
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, v]) => ` ${k}="${escape(v)}"`)
      .join("");
    const kids = [...el.childNodes]
      .map((n) => {
        if (n.nodeType === 3) return escape(shownText(n, container));
        return n.nodeType === 1 ? walk(n) : "";
      })
      .join("");
    return `<${tag}${attrs}>${kids}</${tag}>`;
  };
  return [...container.children].map(walk).join("");
};
