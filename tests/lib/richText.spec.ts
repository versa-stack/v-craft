// @vitest-environment node
import { describe, expect, it } from "vitest";
import { h } from "vue";
import { renderToString } from "vue/server-renderer";
import {
  convertSimpleTextNodeToRichText,
  createEmptyRichTextDocument,
  isRichTextDocument,
  isSafeRichTextHref,
  isValidHexColor,
  isValidThemeToken,
  plainTextToRichText,
  renderRichText,
  resolveRichTextContent,
  convertRichTextNodeToSimpleText,
  mergeRichTextContext,
  richTextDocumentToPlainText,
  type RichTextDocument,
  type RichTextTranslations,
} from "../../src/lib/richText";

describe("plain text conversion", () => {
  it.each(["", " \r\n\t "])("makes an empty document from %j", (text) => {
    expect(plainTextToRichText(text, "h1")).toEqual(createEmptyRichTextDocument());
  });

  it("keeps single line breaks and splits consecutive line breaks into blocks", () => {
    expect(plainTextToRichText("First\r\nSecond\rThird\n\n\n<Fourth>")).toEqual({
      type: "doc",
      content: [
        { type: "paragraph", content: [
          { type: "text", text: "First" }, { type: "hardBreak" },
          { type: "text", text: "Second" }, { type: "hardBreak" }, { type: "text", text: "Third" },
        ] },
        { type: "paragraph", content: [{ type: "text", text: "<Fourth>" }] },
      ],
    });
  });

  it.each([1, 2, 3, 4, 5, 6])("uses heading level %d only for the first block", (level) => {
    expect(plainTextToRichText("Title\n\nBody", `H${level}`).content).toMatchObject([
      { type: "heading", attrs: { level } },
      { type: "paragraph" },
    ]);
  });

  it.each([undefined, "h2"])("treats whitespace-filled blank lines as block separators with tag %j", (tag) => {
    expect(plainTextToRichText(" \t\n \nFirst\n   \nSecond\n\t\nThird\n \n\t ", tag)).toEqual({
      type: "doc",
      content: [
        {
          ...(tag ? { type: "heading", attrs: { level: 2 } } : { type: "paragraph" }),
          content: [{ type: "text", text: "First" }],
        },
        { type: "paragraph", content: [{ type: "text", text: "Second" }] },
        { type: "paragraph", content: [{ type: "text", text: "Third" }] },
      ],
    });
  });

  it("preserves node metadata and props, converting all supported translations", () => {
    const italian = plainTextToRichText("Ciao");
    const metadata = {
      uuid: "text", parentUuid: "parent", slots: { default: [] }, visible: false,
      rules: {}, interactions: [{ on: "dblclick" }], slotsPropsPropsMap: { default: { class: "className" } },
    };
    const node = {
      ...metadata,
      componentName: "CraftComponentSimpleText",
      props: { class: "lead", content: "Hello", componentName: "h2", translations: { fr: "Salut", it: italian, es: 7 } },
    };
    expect(convertSimpleTextNodeToRichText(node)).toEqual({
      ...metadata,
      componentName: "CraftComponentRichText",
      props: {
        class: "lead",
        content: plainTextToRichText("Hello", "h2"),
        translations: { fr: plainTextToRichText("Salut", "h2"), it: italian },
      },
    });
    expect(node.props.content).toBe("Hello");
    expect(node.props.componentName).toBe("h2");
  });

  it("handles non-string content and non-map translations", () => {
    const node = {
      uuid: "text", slots: {}, componentName: "CraftComponentSimpleText",
      props: { content: 12, translations: ["No"] },
    };
    expect(convertSimpleTextNodeToRichText(node).props).toEqual({ content: createEmptyRichTextDocument() });
  });

  it("drops bindings that target plain text props but preserves unrelated bindings", () => {
    const node = {
      uuid: "text", slots: {}, componentName: "CraftComponentSimpleText", props: { content: "Hello" },
      slotsPropsPropsMap: {
        data: { content: "$.title", "$.componentName": "$.tag", class: "$.content" },
        default: { "content.content[0]": "$.paragraph" },
      },
    };
    expect(convertSimpleTextNodeToRichText(node).slotsPropsPropsMap).toEqual({ data: { class: "$.content" } });
    expect(node.slotsPropsPropsMap.data.content).toBe("$.title");
    expect(convertSimpleTextNodeToRichText({
      ...node,
      slotsPropsPropsMap: { data: { "$.content": "$.title", componentName: "$.tag" } },
    })).not.toHaveProperty("slotsPropsPropsMap");
  });

  it.each([
    { componentName: "CraftCanvas" },
    { componentName: "CraftComponentSimpleText", link: { page: "page", node: "source" } },
  ])("leaves unsupported nodes unchanged: %j", (fields) => {
    const node = { uuid: "node", slots: {}, props: { content: "Hello" }, ...fields };
    expect(convertSimpleTextNodeToRichText(node)).toBe(node);
    expect(node.componentName).toBe(fields.componentName);
    expect(node.props.content).toBe("Hello");
  });
});

it("resolves a valid locale, fallback locale, then base content", () => {
  const content = plainTextToRichText("Hello");
  const fr = createEmptyRichTextDocument();
  const it = plainTextToRichText("Ciao");
  const translations = { fr, it, es: { type: "script" } } as unknown as RichTextTranslations;
  expect(resolveRichTextContent(content, translations, "fr", "it")).toBe(fr);
  expect(resolveRichTextContent(content, translations, "es", "it")).toBe(it);
  expect(resolveRichTextContent(content, translations, "es", "de")).toBe(content);
  expect(resolveRichTextContent(content, translations, "", "it")).toBe(it);
  expect(resolveRichTextContent(undefined, translations, "de")).toBeNull();
});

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

describe("plain text output", () => {
  it("flattens documents to plain text with paragraph, break and list newlines", () => {
    const doc: RichTextDocument = {
      type: "doc",
      content: [
        { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Title" }] },
        {
          type: "paragraph",
          content: [
            { type: "text", text: "First" },
            { type: "hardBreak" },
            { type: "text", text: "Second" },
          ],
        },
        {
          type: "bulletList",
          content: [
            { type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: "One" }] }] },
            { type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: "Two" }] }] },
          ],
        },
      ],
    };
    expect(richTextDocumentToPlainText(doc)).toBe("Title\n\nFirst\nSecond\n\nOne\nTwo");
  });

  it("converts a rich text node back to a simple text node", () => {
    const italian = plainTextToRichText("Ciao");
    const node = {
      uuid: "text",
      parentUuid: "parent",
      slots: {},
      componentName: "CraftComponentRichText",
      props: {
        class: "lead",
        content: plainTextToRichText("Hello\nWorld"),
        translations: { it: italian, bad: 12 },
      },
    };
    expect(convertRichTextNodeToSimpleText(node)).toEqual({
      uuid: "text",
      parentUuid: "parent",
      slots: {},
      componentName: "CraftComponentSimpleText",
      props: {
        class: "lead",
        content: "Hello\nWorld",
        componentName: "p",
        translations: { it: "Ciao" },
      },
    });
  });

  it.each([1, 3, 6])("gives a text that starts with heading %i its tag back", (level) => {
    const node = {
      uuid: "n",
      slots: {},
      componentName: "CraftComponentRichText",
      props: { content: plainTextToRichText("Title", `h${level}`) },
    };
    expect(convertRichTextNodeToSimpleText(node).props.componentName).toBe(`h${level}`);
  });

  it("leaves non-rich-text nodes unchanged", () => {
    const node = { uuid: "n", slots: {}, componentName: "CraftCanvas", props: {} };
    expect(convertRichTextNodeToSimpleText(node)).toBe(node);
  });
});

describe("rich text context merge", () => {
  it("lets each defined field of the override win and merges messages", () => {
    const base = {
      locale: "de",
      fallbackLocale: "en",
      colorTokens: ["brand"],
      messages: { bold: "Fett", done: "Fertig" },
    };
    expect(
      mergeRichTextContext(base, { locale: "fr", fallbackLocale: undefined, messages: { bold: "Gras" } }),
    ).toEqual({
      locale: "fr",
      fallbackLocale: "en",
      colorTokens: ["brand"],
      messages: { bold: "Gras", done: "Fertig" },
    });
  });

  it("returns an empty context when both sides are empty", () => {
    expect(mergeRichTextContext(null, undefined)).toEqual({});
  });
});
