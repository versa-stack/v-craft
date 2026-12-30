import { enableAutoUnmount, mount } from "@vue/test-utils";
import type { Editor } from "@tiptap/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import { nextTick } from "vue";
import CraftRichTextEditor from "../../src/components/CraftRichTextEditor.vue";
import editorSource from "../../src/components/CraftRichTextEditor.vue?raw";
import CraftRichTextViewer from "../../src/components/CraftRichTextViewer.vue";
import { isRichTextDocument, type RichTextDocument } from "../../src/lib/richText";

enableAutoUnmount(afterEach);
const content: RichTextDocument = {
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "text", text: "Select me" }] }],
};

const toolbarOptions = [
  ["Block format", "1"],
  ["Text alignment", "left"],
  ["Theme color", "brand"],
  ["Font family", "body"],
  ["Font size", "big"],
] as const;

async function mountEditor(document: RichTextDocument | null = content, attachTo?: HTMLElement) {
  const wrapper = mount(CraftRichTextEditor, {
    attachTo,
    props: {
      content: document,
      colorTokens: ["brand", "accent", "not a token"],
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

function contrast(colorA: string, colorB: string) {
  const luminance = (color: string) => {
    const hex = color.slice(1);
    const channels = hex.length === 3 ? [...hex].map((channel) => channel.repeat(2)) : hex.match(/.{2}/g) ?? [];
    return channels.map((channel) => parseInt(channel, 16) / 255)
      .map((channel) => channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4)
      .reduce((sum, channel, i) => sum + channel * [0.2126, 0.7152, 0.0722][i], 0);
  };
  const [dark, light] = [luminance(colorA), luminance(colorB)].sort((a, b) => a - b);
  return (light + 0.05) / (dark + 0.05);
}

describe("CraftRichTextEditor", () => {
  it("bundles ProseMirror whitespace rules for the canvas iframe", () => {
    expect(editorSource.split("<style scoped>")[1]).toMatch(
      /\.v-craft-rich-text-editor__content\s+:deep\(\.ProseMirror\)\s*\{[^}]*white-space:\s*pre-wrap;[^}]*white-space:\s*break-spaces;/,
    );
  });

  it("keeps toolbar control borders and pressed states distinguishable", () => {
    const stylesheet = new CSSStyleSheet();
    stylesheet.replaceSync(editorSource.split("<style scoped>")[1].split("</style>")[0]);
    const rules = Array.from(stylesheet.cssRules) as CSSStyleRule[];
    const toolbar = rules.find((rule) => rule.selectorText === ".v-craft-rich-text-toolbar")!.style;
    const control = rules.find((rule) => rule.selectorText.includes(":is(button, select"))!.style;
    const pressed = rules.find((rule) => rule.selectorText.includes('[aria-pressed="true"]'))!.style;
    expect(contrast(control.borderColor, toolbar.backgroundColor)).toBeGreaterThanOrEqual(3);
    expect(contrast(control.borderColor, control.backgroundColor)).toBeGreaterThanOrEqual(3);
    expect(contrast(pressed.backgroundColor, control.backgroundColor)).toBeGreaterThanOrEqual(3);
    expect(contrast(pressed.color, pressed.backgroundColor)).toBeGreaterThanOrEqual(4.5);
  });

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

  it("localizes toolbar names, controls, and validation messages while retaining defaults", async () => {
    const { wrapper, toolbar, selectText, button } = await mountEditor();
    await selectText();
    await wrapper.setProps({ messages: {
      textbox: "Texte enrichi",
      toolbar: "Mise en forme",
      bold: "Gras",
      boldText: "G",
      heading: "Titre {level}",
      linkUrl: "Adresse du lien",
      invalidLink: "Adresse invalide",
      done: "Terminé",
    } });
    expect(wrapper.get(".tiptap").attributes("aria-label")).toBe("Texte enrichi");
    expect(toolbar().attributes("aria-label")).toBe("Mise en forme");
    expect(button("Gras").text()).toBe("G");
    expect(button("Italic").text()).toBe("I");
    expect(toolbar().get('select[aria-label="Block format"] option[value="2"]').text()).toBe("Titre 2");
    const link = toolbar().get('input[aria-label="Adresse du lien"]');
    expect(link.attributes("placeholder")).toBe("Adresse du lien");
    await link.setValue("invalid:link");
    await toolbar().get("form:has(input[type=checkbox])").trigger("submit");
    expect(toolbar().get('[role="alert"]').text()).toBe("Adresse invalide");
    expect(toolbar().findAll("button").at(-1)?.text()).toBe("Terminé");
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

  it("opens and focuses the toolbar with Alt+F10 from a collapsed list selection", async () => {
    const { wrapper, editor, toolbar, button } = await mountEditor({
      type: "doc",
      content: [{
        type: "bulletList",
        content: [{
          type: "listItem",
          content: [{ type: "paragraph", content: [{ type: "text", text: "List item" }] }],
        }],
      }],
    }, window.document.body);
    const text = wrapper.get<HTMLElement>(".tiptap");
    await vi.waitFor(() => expect(window.document.activeElement).toBe(text.element));
    const before = editor().state;
    expect(before.selection.empty).toBe(true);
    expect(wrapper.find('[role="group"]').exists()).toBe(false);

    await text.trigger("keydown", { key: "F10", altKey: true });
    expect(toolbar().element.contains(window.document.activeElement)).toBe(true);
    expect(window.document.activeElement).toBe(button("Bold").element);
    expect(editor().state.doc.eq(before.doc)).toBe(true);
    expect(editor().state.selection.eq(before.selection)).toBe(true);
    expect(wrapper.emitted("update:content")).toBeUndefined();

    text.element.focus();
    await nextTick();
    expect(wrapper.find('[role="group"]').exists()).toBe(false);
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

  it("can reselect the same theme token after applying a custom hex color", async () => {
    const { emitted, toolbar, selectText } = await mountEditor();
    await selectText();
    const themeColor = toolbar().get<HTMLSelectElement>('select[aria-label="Theme color"]');
    await themeColor.setValue("brand");
    expect(themeColor.element.value).toBe("brand");
    expect(emitted()).toMatchObject({ content: [{ content: [{ marks: [
      { type: "textStyle", attrs: { color: "brand" } },
    ] }] }] });

    const colorForm = toolbar().findAll("form")[0];
    await colorForm.get('input[aria-label="Custom hex color"]').setValue("#123456");
    await colorForm.trigger("submit");
    expect(emitted()).toMatchObject({ content: [{ content: [{ marks: [
      { type: "textStyle", attrs: { color: "#123456" } },
    ] }] }] });
    expect(themeColor.element.value).toBe("");

    await themeColor.setValue("brand");
    expect(themeColor.element.value).toBe("brand");
    expect(emitted()).toMatchObject({ content: [{ content: [{ marks: [
      { type: "textStyle", attrs: { color: "brand" } },
    ] }] }] });
  });

  it("syncs the open toolbar when the selection moves between blocks", async () => {
    const { editor, toolbar } = await mountEditor({
      type: "doc",
      content: [
        {
          type: "paragraph",
          attrs: { textAlign: "center" },
          content: [{
            type: "text",
            text: "First",
            marks: [{ type: "textStyle", attrs: { color: "brand", fontFamily: "body", fontSize: "big" } }],
          }],
        },
        {
          type: "heading",
          attrs: { level: 2, textAlign: "right" },
          content: [{ type: "text", text: "Second" }],
        },
      ],
    });
    const values = () => toolbar().findAll<HTMLSelectElement>("select").map(({ element }) => element.value);
    editor().commands.setTextSelection({ from: 1, to: 4 });
    await nextTick();
    const toolbarElement = toolbar().element;
    expect(values()).toEqual(["0", "center", "brand", "body", "big"]);

    const nextBlockStart = editor().state.doc.child(0).nodeSize + 1;
    editor().commands.setTextSelection({ from: nextBlockStart, to: nextBlockStart + 3 });
    await nextTick();
    expect(toolbar().element).toBe(toolbarElement);
    expect(values()).toEqual(["2", "right", " ", " ", " "]);
  });

  it.each(["accent", null])("clears theme color for a selection mixing brand and %j", async (otherColor) => {
    const { editor, toolbar, selectText } = await mountEditor({
      type: "doc",
      content: [{
        type: "paragraph",
        content: [
          { type: "text", text: "First", marks: [{ type: "textStyle", attrs: { color: "brand" } }] },
          {
            type: "text",
            text: " second",
            marks: otherColor ? [{ type: "textStyle", attrs: { color: otherColor } }] : undefined,
          },
        ],
      }],
    });
    editor().commands.setTextSelection({ from: 1, to: 6 });
    await nextTick();
    const color = toolbar().get<HTMLSelectElement>('select[aria-label="Theme color"]');
    expect(color.element.value).toBe("brand");

    await selectText();
    expect(color.element.value).toBe("");
    await color.setValue("accent");
    expect(color.element.value).toBe("accent");
  });

  it.each(toolbarOptions)("keeps %s focused with its selected option after keyboard change", async (label, value) => {
    const { wrapper, toolbar, selectText } = await mountEditor(content, window.document.body);
    await vi.waitFor(() => expect(window.document.activeElement).toBe(wrapper.get(".tiptap").element));
    await selectText();
    const select = toolbar().get<HTMLSelectElement>(`select[aria-label="${label}"]`);
    await select.trigger("pointerdown");
    select.element.focus();
    expect(window.document.activeElement).toBe(select.element);
    await select.trigger("keydown", { key: "ArrowDown" });
    await select.setValue(value);
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    expect(window.document.activeElement).toBe(select.element);
    expect(select.element.value).toBe(value);
  });

  it.each(toolbarOptions)("returns focus to the editor after a pointer pick on %s", async (label, value) => {
    const { wrapper, toolbar, selectText } = await mountEditor(content, window.document.body);
    const editor = wrapper.get(".ProseMirror").element;
    await vi.waitFor(() => expect(window.document.activeElement).toBe(editor));
    await selectText();
    const select = toolbar().get<HTMLSelectElement>(`select[aria-label="${label}"]`);
    await select.trigger("pointerdown");
    select.element.focus();
    expect(window.document.activeElement).toBe(select.element);
    await select.setValue(value);
    await vi.waitFor(() => expect(window.document.activeElement).toBe(editor));
    expect(select.element.value).toBe(value);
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

  it.each(["bulletList", "orderedList"] as const)("preserves a nested %s that starts a stored list item", async (type) => {
    const nestedTag = type === "bulletList" ? "ul" : "ol";
    const { editor, emitted, wrapper } = await mountEditor({
      type: "doc",
      content: [{
        type: "bulletList",
        content: [{
          type: "listItem",
          content: [{
            type,
            ...(type === "orderedList" ? { attrs: { start: 3 } } : {}),
            content: [{
              type: "listItem",
              content: [{ type: "paragraph", content: [{ type: "text", text: "Nested text" }] }],
            }],
          }],
        }],
      }],
    });
    expect(wrapper.get(".tiptap ul > li > p:first-child").text()).toBe("");
    const nestedList = `.tiptap ul > li > ${nestedTag}`;
    if (type === "orderedList") expect(wrapper.get(nestedList).attributes("start")).toBe("3");
    expect(wrapper.get(`${nestedList} > li`).text()).toBe("Nested text");

    editor().commands.insertContent(" revised");
    const reopened = await mountEditor(emitted());
    expect(reopened.wrapper.get(`${nestedList} > li`).text()).toBe("Nested text revised");
  });

  it("keeps paragraph text when a stored document also contains an empty list", async () => {
    const { editor, emitted, wrapper } = await mountEditor({
      type: "doc",
      content: [
        { type: "paragraph", content: [{ type: "text", text: "Keep this text" }] },
        { type: "bulletList", content: [] },
      ],
    });
    expect(wrapper.get(".tiptap p").text()).toBe("Keep this text");
    expect(wrapper.find(".tiptap ul").exists()).toBe(false);
    editor().commands.insertContent(" revised");
    expect(emitted()).toMatchObject({
      content: [{ type: "paragraph", content: [{ text: "Keep this text revised" }] }],
    });
  });

  it("shows the stored content read-only when the editor rejects its marks", async () => {
    const { wrapper } = await mountEditor({
      type: "doc",
      content: [{
        type: "paragraph",
        content: [{ type: "text", text: "Keep this text", marks: [{ type: "bold" }, { type: "bold" }] }],
      }],
    });
    expect(wrapper.get('[role="alert"]').text()).toContain("The stored content has not changed.");
    expect(wrapper.get(".v-craft-rich-text").text()).toBe("Keep this text");
    expect(wrapper.find(".tiptap").exists()).toBe(false);
    expect(wrapper.emitted("update:content")).toBeUndefined();
    await wrapper.get("button").trigger("keydown", { key: "F10", altKey: true });
    expect(wrapper.find('[role="group"]').exists()).toBe(false);
  });

  it("preserves renderable content read-only when a stored document fails validation", async () => {
    const content = {
      type: "doc",
      content: [
        { type: "paragraph", content: [{ type: "text", text: "Keep this text" }] },
        { type: "unknownBlock" },
      ],
    };
    expect(isRichTextDocument(content)).toBe(false);
    const { wrapper } = await mountEditor(content as RichTextDocument);
    expect(wrapper.get(".v-craft-rich-text p").text()).toBe("Keep this text");
    expect(wrapper.get('[role="alert"]').text()).toContain("The stored content has not changed.");
    expect(wrapper.find(".tiptap").exists()).toBe(false);
    await wrapper.get("button").trigger("click");
    expect(wrapper.emitted("done")).toHaveLength(1);
    expect(wrapper.emitted("update:content")).toBeUndefined();
  });

  it("renders links without navigation targets in the read-only fallback", async () => {
    const { wrapper } = await mountEditor({
      type: "doc",
      content: [{
        type: "paragraph",
        content: [{
          type: "text",
          text: "Read more",
          marks: [{ type: "bold" }, { type: "bold" }, { type: "link", attrs: { href: "/about" } }],
        }],
      }],
    });
    const preview = wrapper.get(".v-craft-rich-text");
    expect(preview.find("a, [href]").exists()).toBe(false);
    expect(preview.get("span.v-craft-rich-text-link").text()).toBe("Read more");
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

describe("language select", () => {
  it("shows the edited language and emits update:locale on change", async () => {
    const wrapper = mount(CraftRichTextEditor, {
      props: {
        content,
        locale: "de",
        languageOptions: [
          { value: "", label: "Default" },
          { value: "de", label: "de (no text)" },
          { value: "en", label: "en" },
        ],
      },
    });
    await nextTick();
    const select = wrapper.get('select[aria-label="Language"]');
    expect((select.element as HTMLSelectElement).value).toBe("de");
    await select.setValue("en");
    expect(wrapper.emitted("update:locale")).toEqual([["en"]]);
    await select.setValue("");
    expect(wrapper.emitted("update:locale")?.at(-1)).toEqual([null]);
  });

  it("hides the language select with fewer than two options", async () => {
    const wrapper = mount(CraftRichTextEditor, {
      props: { content, languageOptions: [{ value: "", label: "Default" }] },
    });
    await nextTick();
    expect(wrapper.find('select[aria-label="Language"]').exists()).toBe(false);
  });
});
