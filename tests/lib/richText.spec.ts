// @vitest-environment node
import { describe, expect, it } from "vitest";
import { h } from "vue";
import { renderToString } from "vue/server-renderer";
import {
  createEmptyRichTextDocument,
  isRichTextDocument,
  isSafeRichTextHref,
  isValidHexColor,
  isValidThemeToken,
  renderRichText,
  type RichTextDocument,
} from "../../src/lib/richText";

describe("rich text validation", () => {
  it.each([
    "http://example.com", "HTTPS://example.com", "mailto:hi@example.com",
    "tel:+12345678", "/path", "./path", "../path", "path", "#anchor", "?query",
    "/path?next=https://example.com", "/a:b",
  ])("allows the link %s", (href) => expect(isSafeRichTextHref(href)).toBe(true));

  it.each([
    "javascript:alert(1)", " JAVASCRIPT:alert(1)", "JaVaScRiPt:alert(1)",
    "java\nscript:alert(1)", "data:text/html,x", "vbscript:x", "ftp://example.com",
    "//example.com", "/\\example.com", "custom :path", "/path\u0000", "", null, 10,
  ])("rejects the link %s", (href) => expect(isSafeRichTextHref(href)).toBe(false));

  it("validates hex color lengths and characters", () => {
    for (const color of ["#abc", "#aBcD", "#123456", "#12345678"]) {
      expect(isValidHexColor(color)).toBe(true);
    }
    for (const color of ["", "abc", "#12", "#12345", "#1234567", "#abcdx1", "#abc\n", "#abc; color:red", null]) {
      expect(isValidHexColor(color)).toBe(false);
    }
  });

  it("validates theme token names without accepting raw CSS", () => {
    for (const token of ["brand-primary", "Sans_1", "2xl"]) {
      expect(isValidThemeToken(token)).toBe(true);
    }
    for (const token of ["", "Brand blue", "brand\n", "var(--brand)", "18px; color:red", "#abc", null]) {
      expect(isValidThemeToken(token)).toBe(false);
    }
  });

  it("recognizes empty and populated documents", () => {
    expect(createEmptyRichTextDocument()).toEqual({ type: "doc", content: [{ type: "paragraph" }] });
    expect(isRichTextDocument(createEmptyRichTextDocument())).toBe(true);
    expect(isRichTextDocument({ type: "doc", content: [] })).toBe(true);
    expect(isRichTextDocument({
      type: "doc",
      content: [{ type: "paragraph", attrs: { textAlign: null }, content: [{
        type: "text", text: "Hello", marks: [{ type: "textStyle", attrs: { color: "brand", fontSize: null } }],
      }] }],
    })).toBe(true);
  });

  it("validates ordered list starts against the signed 32-bit limit", () => {
    const orderedList = (start: number) => ({
      type: "doc",
      content: [{
        type: "orderedList", attrs: { start }, content: [{ type: "listItem", content: [{ type: "paragraph" }] }],
      }],
    });
    expect(isRichTextDocument(orderedList(2_147_483_647))).toBe(true);
    expect(isRichTextDocument(orderedList(2_147_483_648))).toBe(false);
  });

  it("rejects malformed documents and out-of-schema nodes and marks", () => {
    for (const value of [
      null, [], { type: "paragraph" }, { type: "doc", content: {} },
      { type: "doc", content: [{ type: "script" }] },
      { type: "doc", content: [{ type: "text", text: "Text without a paragraph" }] },
      { type: "doc", content: [{ type: "heading", attrs: { level: 0 } }] },
      { type: "doc", content: [{ type: "orderedList", attrs: { start: -1 } }] },
      { type: "doc", content: [{ type: "paragraph", attrs: { textAlign: "other" } }] },
      { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: 5 }] }] },
      { type: "doc", content: [{
        type: "paragraph", content: [{ type: "text", text: "x", marks: [{ type: "strike" }] }],
      }] },
      { type: "doc", content: [{
        type: "paragraph", content: [{
          type: "text", text: "x", marks: [{ type: "link", attrs: { href: "javascript:alert(1)" } }],
        }],
      }] },
    ]) {
      expect(isRichTextDocument(value)).toBe(false);
    }
  });
});

it("renders without a DOM and returns no children for an invalid root", async () => {
  expect(renderRichText({ type: "script", content: [] })).toEqual([]);
  expect(renderRichText(null)).toEqual([]);
  const content = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "<Hello>" }] }] };
  expect(await renderToString(h("div", renderRichText(content)))).toBe("<div><p>&lt;Hello&gt;</p></div>");
});

it("renders CRLF and CR as LF without changing the stored text", async () => {
  const node = { type: "text", text: "First\r\nSecond\rThird\nFourth" };
  const content = { type: "doc", content: [{ type: "paragraph", content: [node] }] };
  expect(await renderToString(h("div", renderRichText(content)))).toBe("<div><p>First\nSecond\nThird\nFourth</p></div>");
  expect(node.text).toBe("First\r\nSecond\rThird\nFourth");
});

it("rejects and truncates lists nested beyond the depth limit without throwing", async () => {
  const nestedList = (levels: number): RichTextDocument => {
    let content: RichTextDocument["content"] = [{
      type: "paragraph", content: [{ type: "text", text: "Innermost item" }],
    }];
    for (let level = 0; level < levels; level++) {
      content = [{ type: "bulletList", content: [{ type: "listItem", content }] }];
    }
    return { type: "doc", content };
  };

  const withinLimit = nestedList(31);
  expect(isRichTextDocument(withinLimit)).toBe(true);
  expect(await renderToString(h("div", renderRichText(withinLimit)))).toContain("Innermost item");

  const overLimit = nestedList(5000);
  expect(isRichTextDocument(overLimit)).toBe(false);
  const html = await renderToString(h("div", renderRichText(overLimit)));
  expect(html.match(/<ul>/g)).toHaveLength(32);
  expect(html).not.toContain("Innermost item");
});
