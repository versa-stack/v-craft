import { enableAutoUnmount, mount } from "@vue/test-utils";
import type { Editor } from "@tiptap/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import { nextTick } from "vue";
import CraftRichTextEditor from "../../src/components/CraftRichTextEditor.vue";
import CraftRichTextViewer from "../../src/components/CraftRichTextViewer.vue";
import { isRichTextDocument, type RichTextDocument } from "../../src/lib/richText";

enableAutoUnmount(afterEach);
const content: RichTextDocument = {
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "text", text: "Select me" }] }],
};

async function mountEditor(document: RichTextDocument | null = content) {
  const wrapper = mount(CraftRichTextEditor, {
    props: {
      content: document,
      colorTokens: ["brand", "not a token"],
      fontFamilyTokens: ["body"],
      fontSizeTokens: ["big"],
    },
  });
  await nextTick();
  const editor = () => (wrapper.get(".tiptap").element as HTMLElement & { editor: Editor }).editor;
  const toolbar = () => wrapper.get('[role="group"]');
  const select = (label: string, value: string) => toolbar().get(`select[aria-label="${label}"]`).setValue(value);
  const button = (label: string) => toolbar().get(`button[aria-label="${label}"]`);
  const emitted = () => {
    const value = wrapper.emitted<[RichTextDocument]>("update:content")?.at(-1)?.[0];
    expect(isRichTextDocument(value)).toBe(true);
    return value;
  };
  const selectText = async () => {
    editor().commands.setTextSelection({ from: 1, to: editor().state.doc.content.size - 1 });
    await nextTick();
  };

  return { wrapper, editor, toolbar, select, button, emitted, selectText };
}

describe("CraftRichTextEditor", () => {
  it("anchors the toolbar above the selection and hides it on collapse", async () => {
    const { wrapper, editor, toolbar, selectText } = await mountEditor();
    expect(wrapper.find('[role="group"]').exists()).toBe(false);
    vi.spyOn(editor().view, "coordsAtPos").mockReturnValue({ top: 10, bottom: 30, left: 20, right: 40 });
    vi.spyOn(wrapper.element, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 200, 100));
    await selectText();
    expect(toolbar().attributes("style")).toContain("bottom: 96px");
    vi.spyOn(window.document.documentElement, "clientHeight", "get").mockReturnValue(300);
    vi.spyOn(toolbar().element as HTMLElement, "offsetHeight", "get").mockReturnValue(80);
    editor().commands.setTextSelection({ from: 2, to: 5 });
    await nextTick();
    expect(toolbar().attributes("style")).toContain("bottom: -16px");
    editor().commands.setTextSelection(2);
    await nextTick();
    expect(wrapper.find('[role="group"]').exists()).toBe(false);
  });

  it("formats marks, headings, alignment and lists and renders the emitted document", async () => {
    const { button, wrapper, select, selectText, emitted } = await mountEditor();
    await selectText();
    for (const label of ["Bold", "Italic", "Underline"]) {
      await button(label).trigger("click");
      expect(button(label).attributes("aria-pressed")).toBe("true");
    }
    for (const level of [1, 2, 3, 4, 5, 6]) {
      await select("Block format", String(level));
      expect(wrapper.get(`.tiptap h${level}`).text()).toBe("Select me");
    }
    await select("Block format", "0");
    for (const alignment of ["left", "center", "right", "justify"]) {
      await select("Text alignment", alignment);
      expect(wrapper.get<HTMLElement>(".tiptap p").element.style.textAlign).toBe(alignment);
    }
    await button("Bullet list").trigger("click");
    expect(wrapper.get(".tiptap ul > li").text()).toBe("Select me");
    await button("Numbered list").trigger("click");
    const viewer = mount(CraftRichTextViewer, { props: { content: emitted() } });
    expect(viewer.get<HTMLElement>("ol > li > p").element.style.textAlign).toBe("justify");
    expect(viewer.get("ol strong em u").text()).toBe("Select me");
  });

  it("stores theme token names and validated hex colors", async () => {
    const { wrapper, select, toolbar, selectText, emitted } = await mountEditor();
    await selectText();
    expect(toolbar().text()).not.toContain("not a token");
    await select("Theme color", "brand");
    await select("Font family", "body");
    await select("Font size", "big");
    expect(emitted()).toMatchObject({ content: [{ content: [{ marks: [
      { type: "textStyle", attrs: { color: "brand", fontFamily: "body", fontSize: "big" } },
    ] }] }] });
    expect(wrapper.get<HTMLElement>(".tiptap span").element.style.color).toBe("var(--color-brand)");
    const hex = toolbar().get('input[aria-label="Custom hex color"]');
    const form = toolbar().findAll("form")[0];
    await hex.setValue("not a color");
    await form.trigger("submit");
    expect(toolbar().get('[role="alert"]').text()).toBe("Enter a valid hex color.");
    await hex.setValue("#123456");
    await form.trigger("submit");
    expect(emitted()).toMatchObject({ content: [{ content: [{ marks: [
      { type: "textStyle", attrs: { color: "#123456", fontFamily: "body", fontSize: "big" } },
    ] }] }] });
  });

  it("does not nest a bulleted list when toggling a mixed selection to a numbered list", async () => {
    const { button, editor, wrapper } = await mountEditor({
      type: "doc",
      content: [
        {
          type: "bulletList",
          content: [{
            type: "listItem",
            content: [{ type: "paragraph", content: [{ type: "text", text: "List text" }] }],
          }],
        },
        { type: "paragraph", content: [{ type: "text", text: "Following paragraph" }] },
      ],
    });
    const { doc } = editor().state;
    editor().commands.setTextSelection({ from: 3, to: doc.content.size - 1 });
    await nextTick();
    await button("Numbered list").trigger("click");

    expect(wrapper.find(".tiptap ol > li > ul").exists()).toBe(false);
    expect(wrapper.get(".tiptap").text()).toContain("List text");
    expect(wrapper.get(".tiptap").text()).toContain("Following paragraph");
  });

  it("preserves a heading-first list item through editing and reopening", async () => {
    const document: RichTextDocument = {
      type: "doc",
      content: [{
        type: "bulletList",
        content: [{
          type: "listItem",
          content: [
            { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "List heading" }] },
            { type: "paragraph", content: [{ type: "text", text: "List text" }] },
          ],
        }],
      }],
    };
    expect(isRichTextDocument(document)).toBe(true);
    const { editor, emitted, wrapper } = await mountEditor(document);
    expect(wrapper.get(".tiptap li > h2:first-child").text()).toBe("List heading");
    expect(wrapper.get(".tiptap li > p").text()).toBe("List text");

    editor().commands.insertContent(" revised");
    const saved = emitted();
    expect(saved?.content?.[0]).toMatchObject({
      type: "bulletList",
      content: [{
        type: "listItem",
        content: [
          { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "List heading" }] },
          { type: "paragraph", content: [{ type: "text", text: "List text revised" }] },
        ],
      }],
    });
    const reopened = await mountEditor(saved);
    expect(reopened.wrapper.get(".tiptap li > h2:first-child").text()).toBe("List heading");
    expect(reopened.wrapper.get(".tiptap li > p").text()).toBe("List text revised");
  });

  it("applies supported links, rejects other URLs, and removes links", async () => {
    const { editor, wrapper, toolbar, selectText, emitted } = await mountEditor();
    await selectText();
    const url = toolbar().get('input[aria-label="Link URL"]');
    const form = toolbar().findAll("form")[1];
    await url.setValue("javascript:alert(1)");
    await form.trigger("submit");
    expect(toolbar().get('[role="alert"]').text()).toContain("relative URL");
    expect(wrapper.emitted("update:content")).toBeUndefined();
    expect(editor().commands.setLink({ href: "ftp://example.com" })).toBe(false);
    await form.get('input[type="checkbox"]').setValue(true);
    for (const href of ["http://example.com", "https://example.com", "mailto:hi@example.com", "tel:+12345", "/about"]) {
      await url.setValue(href);
      await form.trigger("submit");
      expect(wrapper.get(".tiptap a").attributes("href")).toBe(href);
      expect(emitted()).toMatchObject({ content: [{ content: [{ marks: [
        { type: "link", attrs: { href, target: "_blank" } },
      ] }] }] });
    }
    await form.get('button[type="button"]').trigger("click");
    expect(wrapper.find(".tiptap a").exists()).toBe(false);
    expect(emitted()).toMatchObject(content);
  });

  it("mounts empty documents and ignores focus changes inside the toolbar", async () => {
    const documents: (RichTextDocument | null)[] = [null, { type: "doc", content: [] }];
    for (const document of documents) {
      const { wrapper, editor, toolbar, selectText } = await mountEditor(document);
      expect(wrapper.get(".tiptap p").text()).toBe("");
      editor().commands.insertContent("New text");
      await selectText();
      const input = toolbar().get("input").element;
      wrapper.get(".tiptap").element.dispatchEvent(new FocusEvent("focusout", { bubbles: true, relatedTarget: input }));
      expect(wrapper.emitted("done")).toBeUndefined();
      input.dispatchEvent(new FocusEvent("focusout", { bubbles: true, relatedTarget: window.document.body }));
      expect(wrapper.emitted("done")).toEqual([[]]);
    }
  });
});
