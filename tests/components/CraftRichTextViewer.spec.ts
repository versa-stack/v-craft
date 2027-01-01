import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";
import { defineComponent, h } from "vue";
import { renderToString } from "vue/server-renderer";
import CraftRichTextViewer from "../../src/components/CraftRichTextViewer.vue";
import { isRichTextDocument, plainTextToRichText, type RichTextDocument } from "../../src/lib/richText";

const text = (value: string) => ({ type: "text" as const, text: value });
const levels = [1, 2, 3, 4, 5, 6] as const;
const alignments = ["left", "center", "right", "justify"] as const;
const links = ["http://example.com", "https://example.com", "mailto:hi@example.com", "tel:+12345678", "/about"];
const completeDocument: RichTextDocument = {
  type: "doc",
  content: [
    {
      type: "paragraph",
      attrs: { textAlign: "center" },
      content: [
        { ...text("Formatted"), marks: [{ type: "bold" }, { type: "italic" }, { type: "underline" }] },
        { type: "hardBreak" },
        ...links.map((href) => ({
          ...text(href), marks: [{ type: "link" as const, attrs: { href, target: "_blank" } }],
        })),
        {
          ...text("Theme"),
          marks: [{ type: "textStyle", attrs: { color: "brand", fontFamily: "body", fontSize: "lg" } }],
        },
        { ...text("Custom color"), marks: [{ type: "textStyle", attrs: { color: "#123456" } }] },
      ],
    },
    ...levels.map((level) => ({
      type: "heading" as const,
      attrs: { level, textAlign: alignments[level - 1] },
      content: [text(`Heading ${level}`)],
    })),
    {
      type: "bulletList",
      content: [{ type: "listItem", content: [{ type: "paragraph", content: [text("Bullet")] }] }],
    },
    {
      type: "orderedList",
      attrs: { start: 3 },
      content: [{ type: "listItem", content: [{ type: "paragraph", content: [text("Ordered")] }] }],
    },
  ],
};

function normalizedHTML(html: string) {
  const body = new DOMParser().parseFromString(html, "text/html").body;
  for (const element of body.querySelectorAll<HTMLElement>("[style]")) {
    element.setAttribute("style", element.style.cssText);
  }
  return body.firstElementChild?.outerHTML;
}

function cssColor(value: string) {
  const element = document.createElement("span");
  element.style.color = value;
  return element.style.color;
}

describe("CraftRichTextViewer", () => {
  it("takes only an element name as its wrapper tag", () => {
    expect(mount(CraftRichTextViewer, { props: { tag: "a b" } }).element.tagName).toBe("DIV");
    expect(mount(CraftRichTextViewer, { props: { tag: "section" } }).element.tagName).toBe("SECTION");
  });

  it("renders the locale and fallback consistently on the server and client", async () => {
    const props = {
      content: plainTextToRichText("Hello"),
      translations: { fr: plainTextToRichText("Bonjour"), it: plainTextToRichText("Ciao") },
      locale: "fr",
      fallbackLocale: "it",
    };
    const viewer = mount(CraftRichTextViewer, { props });
    expect(await renderToString(h(CraftRichTextViewer, props))).toBe(viewer.element.outerHTML);
    expect(viewer.get("p").text()).toBe("Bonjour");
    await viewer.setProps({ locale: "es" });
    expect(viewer.get("p").text()).toBe("Ciao");
    await viewer.setProps({ fallbackLocale: null });
    expect(viewer.get("p").text()).toBe("Hello");
    viewer.unmount();
  });

  it("renders the complete supported format the same in SSR and the client", async () => {
    const props = { content: completeDocument, tag: "article" };
    const server = await renderToString(h(CraftRichTextViewer, props));
    const client = mount(CraftRichTextViewer, { props });
    expect(normalizedHTML(server)).toBe(normalizedHTML(client.element.outerHTML));
    expect(isRichTextDocument(completeDocument)).toBe(true);
    expect(client.element.tagName).toBe("ARTICLE");
    expect(client.classes()).toContain("v-craft-rich-text");
    expect(client.get<HTMLElement>("p").element.style.textAlign).toBe("center");
    expect(client.get("p > strong > em > u").text()).toBe("Formatted");
    expect(client.get("p > br").exists()).toBe(true);
    expect(client.findAll("a").map((anchor) => anchor.attributes("href"))).toEqual(links);
    for (const anchor of client.findAll("a")) {
      expect(anchor.attributes("target")).toBe("_blank");
      expect(anchor.attributes("rel")).toBe("noopener noreferrer");
    }
    for (const level of levels) {
      const heading = client.get<HTMLElement>(`h${level}`);
      expect(heading.text()).toBe(`Heading ${level}`);
      expect(heading.element.style.textAlign).toBe(alignments[level - 1] ?? "");
    }
    const [theme, custom] = client.findAll<HTMLElement>("span");
    expect(theme.element.style.color).toBe("var(--color-brand)");
    expect(theme.element.style.fontFamily).toBe("var(--font-body)");
    expect(theme.element.style.fontSize).toBe("var(--text-lg)");
    expect(custom.element.style.color).toBe(cssColor("#123456"));
    expect(client.get("ul > li > p").text()).toBe("Bullet");
    expect(client.get("ol").attributes("start")).toBe("3");
    expect(client.get("ol > li > p").text()).toBe("Ordered");
  });

  it("renders an empty container for missing or empty content", async () => {
    const emptyContents: (RichTextDocument | null | undefined)[] = [undefined, null, { type: "doc", content: [] }];
    for (const content of emptyContents) {
      const expected = '<div class="v-craft-rich-text"></div>';
      expect(await renderToString(h(CraftRichTextViewer, { content }))).toBe(expected);
      expect(mount(CraftRichTextViewer, { props: { content } }).element.outerHTML).toBe(expected);
    }
  });

  it("preserves only representable ordered list starts in SSR and the client", async () => {
    const content: RichTextDocument = {
      type: "doc",
      content: [2_147_483_647, 2_147_483_648].map((start) => ({
        type: "orderedList",
        attrs: { start },
        content: [{ type: "listItem", content: [{ type: "paragraph", content: [text("Item")] }] }],
      })),
    };
    const props = { content };
    const server = await renderToString(h(CraftRichTextViewer, props));
    const client = mount(CraftRichTextViewer, { props });
    expect(client.element.outerHTML).toBe(server);
    const [valid, invalid] = client.findAll("ol");
    expect(valid.attributes("start")).toBe("2147483647");
    expect(invalid.attributes("start")).toBeUndefined();
  });

  it("uses the same LF line endings in SSR and the client", async () => {
    const content: RichTextDocument = {
      type: "doc",
      content: [{ type: "paragraph", content: [text("First\r\nSecond\rThird\nFourth")] }],
    };
    const props = { content };
    const server = await renderToString(h(CraftRichTextViewer, props));
    const client = mount(CraftRichTextViewer, { props });
    expect(client.element.outerHTML).toBe(server);
    expect(client.get("p").element.textContent).toBe("First\nSecond\nThird\nFourth");
  });

  it("truncates a 5,000-level nested list identically in SSR and the client", async () => {
    let blocks: RichTextDocument["content"] = [
      { type: "paragraph", content: [text("Innermost item")] },
    ];
    for (let level = 0; level < 5000; level++) {
      blocks = [{ type: "bulletList", content: [{ type: "listItem", content: blocks }] }];
    }
    const content: RichTextDocument = { type: "doc", content: blocks };
    const props = { content };
    const server = await renderToString(h(CraftRichTextViewer, props));
    const Host = defineComponent(() => () => h(CraftRichTextViewer, props));
    const client = mount(Host);
    expect(client.element.outerHTML).toBe(server);
    expect(client.findAll("ul")).toHaveLength(32);
    expect(client.text()).not.toContain("Innermost item");
  });

  it("uses the host theme resolver only for valid tokens, not custom hex colors", () => {
    const client = mount(CraftRichTextViewer, {
      props: {
        content: completeDocument,
        resolveToken: (kind) => kind === "color" ? "blue" : undefined,
      },
    });
    const [theme, custom] = client.findAll<HTMLElement>("span");
    expect(theme.element.style.cssText).toBe("color: blue;");
    expect(custom.element.style.color).toBe(cssColor("#123456"));
  });

  it("leaves unsafe and unknown content out without discarding safe text", async () => {
    const content = {
      type: "doc",
      content: [
        { type: "unknown", content: [{ type: "paragraph", content: [text("Unknown node")] }] },
        { type: "script", content: [text("Script node")] },
        { type: "heading", attrs: { level: "1 onclick=alert(1)" } },
        {
          type: "paragraph",
          attrs: { textAlign: "left; color:red", onclick: "alert(1)" },
          content: [
            ...["javascript:alert(1)", " JaVaScRiPt:alert(1)", "data:text/html,x", "vbscript:x"].map((href) => ({
              ...text("Invalid link. "), marks: [{ type: "link", attrs: { href } }],
            })),
            { ...text("Invalid styles. "), marks: [{
              type: "textStyle", attrs: { color: "#abc; color:red", fontFamily: "font; color:red", fontSize: "url(x)" },
            }] },
            { ...text("Unknown mark. "), marks: [{ type: "strike" }] },
            text("<script>alert(1)</script>"),
          ],
        },
      ],
    } as unknown as RichTextDocument;
    const props = { content };
    const server = await renderToString(h(CraftRichTextViewer, props));
    const client = mount(CraftRichTextViewer, { props });
    const escaped = '&lt;script&gt;alert(1)&lt;/script&gt;';
    const expectedText = "Invalid link. ".repeat(4) + "Invalid styles. Unknown mark. ";
    expect(server).toBe(`<div class="v-craft-rich-text"><p>${expectedText}${escaped}</p></div>`);
    expect(client.get("p").text()).toBe(expectedText + "<script>alert(1)</script>");
    expect(client.findAll("a, script, span, s, [style], [onclick]")).toHaveLength(0);
  });
});
