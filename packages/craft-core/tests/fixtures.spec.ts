import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { normalize } from "../fixtures/normalize.js";

const dir = join(dirname(fileURLToPath(import.meta.url)), "..", "fixtures");
const read = (file: string) => readFileSync(join(dir, file), "utf-8");
const names: string[] = JSON.parse(read("index.json"));

const expectNodes = (nodes: any) => {
  expect(Array.isArray(nodes)).toBe(true);
  for (const node of nodes) {
    expect(node).toMatchObject({ uuid: expect.any(String), componentName: expect.any(String) });
    Object.values(node.slots ?? {}).forEach(expectNodes);
  }
};

describe("parity fixtures", () => {
  it("lists every tree and its HTML", () => {
    const files = readdirSync(dir).filter((f) => /\.(json|html)$/.test(f) && f !== "index.json" && f !== "refused-props.json");
    expect(files.sort()).toEqual(names.flatMap((n) => [`${n}.html`, `${n}.json`]).sort());
  });

  it.each(names)("%s holds a page tree", (name) => {
    expect(JSON.parse(read(`${name}.json`)).nodes).not.toHaveLength(0);
    expectNodes(JSON.parse(read(`${name}.json`)).nodes);
  });

  it.each(names)("%s holds normalised HTML", (name) => {
    const html = read(`${name}.html`).trimEnd();
    expect(html).not.toBe("");
    expect(normalize(html)).toBe(html);
  });
});

describe("normalize", () => {
  it("keeps the space before an inline element", () => {
    const html = "<p>Hello <!----><strong>world </strong></p>";
    expect(normalize(html)).toBe("<p>Hello <strong>world</strong></p>");
  });

  it("keeps escaped text and attributes apart from markup", () => {
    const escaped = '<p title="&quot;&amp;">&lt;b&gt;x&lt;/b&gt;</p>';
    expect(normalize(escaped)).toBe(escaped);
    expect(normalize("<p><b>x</b></p>")).toBe("<p><b>x</b></p>");
  });

  it("keeps the space at the end of an inline element before text", () => {
    const spaced = "<p><strong>Hello </strong>world</p>";
    expect(normalize(spaced)).toBe(spaced);
    expect(normalize("<p><strong>Hello</strong>world</p>")).not.toBe(spaced);
    expect(normalize("<p><em><strong>Hello </strong></em></p>")).toBe(
      "<p><em><strong>Hello</strong></em></p>",
    );
  });

  it("ignores whitespace between block elements", () => {
    const html = "<div>\n  <ul>\n    <li>a </li>\n    <!---->\n    <li>b</li>\n  </ul>\n</div>";
    expect(normalize(html)).toBe("<div><ul><li>a</li><li>b</li></ul></div>");
    expect(normalize("<p><b>a</b> <i>b</i></p>")).toBe("<p><b>a</b> <i>b</i></p>");
    expect(normalize("<pre><b>a</b>\n</pre>")).toBe("<pre><b>a</b>\n</pre>");
  });

  it("keeps non-breaking spaces", () => {
    expect(normalize("<p>&nbsp;</p>")).toBe("<p>\u00a0</p>");
    expect(normalize("<p>a&nbsp;</p>")).toBe("<p>a\u00a0</p>");
  });
});
