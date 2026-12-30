import { enableAutoUnmount, flushPromises, mount } from "@vue/test-utils";
import type { Editor } from "@tiptap/core";
import { freshStores } from "../helpers";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { computed, createSSRApp, h, ref } from "vue";
import { renderToString } from "vue/server-renderer";
import CraftComponentRichText from "../../src/components/CraftComponentRichText.vue";
import CraftNodeEditor from "../../src/components/CraftNodeEditor.vue";
import { loadRichTextEditor } from "../../src/components/lazyRichTextEditor";
import { vCraftRichTextKey } from "../../src/components/richTextContext";
import CraftNodeResolver from "../../src/lib/CraftNodeResolver";
import type { CraftNode } from "../../src/lib/craftNode";
import {
  createEmptyRichTextDocument,
  plainTextToRichText,
  type RichTextContext,
  type RichTextDocument,
} from "../../src/lib/richText";
import { defaultResolvers } from "../../src/resolvers/default";

vi.mock("../../src/components/lazyRichTextEditor", async (importOriginal) => {
  const original =
    await importOriginal<
      typeof import("../../src/components/lazyRichTextEditor")
    >();
  return {
    ...original,
    loadRichTextEditor: vi.fn(original.loadRichTextEditor),
  };
});

enableAutoUnmount(afterEach);
beforeEach(() => vi.clearAllMocks());

const content: RichTextDocument = {
  type: "doc",
  content: [
    { type: "paragraph", content: [{ type: "text", text: "Original" }] },
  ],
};

function mountCanvas(
  enabled: boolean,
  document = content,
  props?: Record<string, unknown>,
  richText?: RichTextContext,
) {
  const stores = freshStores();
  const editor = stores.editor;
  if (enabled) editor.enable();
  const node: CraftNode = {
    uuid: "rich-text",
    componentName: "CraftComponentRichText",
    props: { content: document, ...props },
    slots: {},
  };
  const parent: CraftNode = {
    uuid: "parent",
    componentName: "CraftCanvas",
    props: {},
    slots: { default: [node] },
  };
  editor.setNodes([parent]);
  const resolver = ref(new CraftNodeResolver(defaultResolvers));
  const canvas = mount(CraftNodeEditor, {
    attachTo: window.document.body,
    props: { craftNode: node },
    global: {
      components: { CraftComponentRichText },
      stubs: ["CraftNodeViewer"],
      provide: {
        ...stores.provide,
        resolver,
        ...(richText ? { [vCraftRichTextKey]: computed(() => richText) } : {}),
      },
    },
  });
  return {
    canvas,
    editor,
    node,
    parent,
    richText: canvas.getComponent(CraftComponentRichText),
  };
}

describe("CraftComponentRichText", () => {
  it("renders read-only content without loading the TipTap editor", async () => {
    const viewer = mount(CraftComponentRichText, { props: { content } });
    const { richText, editor } = mountCanvas(false);
    for (const wrapper of [viewer, richText]) {
      expect(wrapper.get(".v-craft-rich-text p").text()).toBe("Original");
      expect(wrapper.attributes("tabindex")).toBeUndefined();
      expect(wrapper.attributes("role")).toBeUndefined();
      expect(wrapper.attributes("aria-label")).toBeUndefined();
      await wrapper.trigger("dblclick");
    }
    expect(loadRichTextEditor).not.toHaveBeenCalled();
    expect(editor.draggingDisabled).toBe(false);
  });

  it("renders interactive links only outside editor mode", async () => {
    const linked: RichTextDocument = {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [
            {
              type: "text",
              text: "Read more",
              marks: [{ type: "link", attrs: { href: "/about" } }],
            },
          ],
        },
      ],
    };
    const { editor, richText } = mountCanvas(false, linked);
    expect(richText.get("a").attributes("href")).toBe("/about");

    editor.enable();
    await flushPromises();
    expect(richText.attributes("role")).toBe("button");
    expect(richText.attributes("tabindex")).toBe("0");
    expect(richText.find("a, [href]").exists()).toBe(false);
    expect(richText.get("span.v-craft-rich-text-link").text()).toBe(
      "Read more",
    );
  });

  it("renders standalone on the server without injection warnings", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    try {
      const html = await renderToString(
        createSSRApp({ render: () => h(CraftComponentRichText, { content }) }),
      );
      expect(html).toContain("<p>Original</p>");
      expect(warn).not.toHaveBeenCalled();
    } finally {
      warn.mockRestore();
    }
  });

  it("renders the site language on the server from the plugin context", async () => {
    const app = createSSRApp({
      render: () =>
        h(CraftComponentRichText, {
          content,
          translations: { de: plainTextToRichText("Hallo") },
        }),
    });
    app.provide(vCraftRichTextKey, computed(() => ({ locale: "de" })));
    const html = await renderToString(app);
    expect(html).toContain("<p>Hallo</p>");
    expect(html).not.toContain("Original");
  });

  it.each(["Enter", " "])(
    "opens with %j and restores focus on Escape",
    async (key) => {
      const { canvas, richText } = mountCanvas(true);
      expect(richText.attributes("tabindex")).toBe("0");
      expect(richText.attributes("role")).toBe("button");
      expect(richText.attributes("aria-label")).toBe("Edit rich text");
      (richText.element as HTMLElement).focus();
      expect(window.document.activeElement).toBe(richText.element);
      await richText.trigger("keydown", { key });
      await vi.waitFor(() =>
        expect(window.document.activeElement).toBe(
          canvas.get(".tiptap").element,
        ),
      );
      expect(richText.attributes("tabindex")).toBeUndefined();
      expect(richText.attributes("role")).toBeUndefined();
      expect(richText.attributes("aria-label")).toBeUndefined();
      await canvas.get(".tiptap").trigger("keydown", { key: "Escape" });
      await vi.waitFor(() =>
        expect(window.document.activeElement).toBe(richText.element),
      );
      expect(richText.attributes("tabindex")).toBe("0");
      expect(richText.attributes("role")).toBe("button");
      expect(richText.attributes("aria-label")).toBe("Edit rich text");
    },
  );

  it("loads on double click, edits in place, and saves when editing ends", async () => {
    const { canvas, richText, editor, node } = mountCanvas(true);
    expect(loadRichTextEditor).not.toHaveBeenCalled();
    await richText.trigger("dblclick");
    await vi.waitFor(() => expect(canvas.find(".tiptap").exists()).toBe(true));
    expect(loadRichTextEditor).toHaveBeenCalledOnce();
    expect(editor.draggingDisabled).toBe(true);

    const element = canvas.get(".tiptap").element as HTMLElement & {
      editor: Editor;
    };
    element.editor.commands.insertContent(" revised");
    expect(editor.nodeMap.get(node.uuid)?.props.content).toEqual(content);
    await canvas.get(".tiptap").trigger("keydown", { key: "Escape" });

    expect(canvas.find(".tiptap").exists()).toBe(false);
    expect(editor.draggingDisabled).toBe(false);
    const updated = editor.nodeMap.get(node.uuid)?.props.content;
    expect(updated).toMatchObject({
      content: [{ content: [{ text: "Original revised" }] }],
    });
    expect(richText.emitted("update:content")).toEqual([[updated]]);
  });

  it("keeps an empty rich text block editable on double-click", async () => {
    const empty = createEmptyRichTextDocument();
    const { canvas, richText } = mountCanvas(true, empty);
    expect(richText.get(".v-craft-rich-text p").text()).toBe("");
    expect(richText.classes()).toContain("v-craft-editable-rich-text");
    await richText.trigger("dblclick");
    await vi.waitFor(() =>
      expect(canvas.find(".tiptap p").exists()).toBe(true),
    );
    expect(canvas.get(".tiptap p").text()).toBe("");
    expect(loadRichTextEditor).toHaveBeenCalledOnce();
  });

  it.each([
    {
      field: "default content",
      props: undefined,
      expected: { content: plainTextToRichText("Original revised") },
    },
    {
      field: "localized translation",
      props: { locale: "fr", translations: { fr: plainTextToRichText("Bonjour") } },
      expected: {
        content,
        translations: { fr: plainTextToRichText("Bonjour revised") },
      },
    },
  ])("notifies subscribers and replaces the parent slot after saving $field", async ({ props, expected }) => {
    const { canvas, richText, editor, node, parent } = mountCanvas(true, content, props);
    await richText.trigger("dblclick");
    await vi.waitFor(() => expect(canvas.find(".tiptap").exists()).toBe(true));
    const field = canvas.get(".tiptap");
    (field.element as HTMLElement & { editor: Editor }).editor.commands.insertContent(" revised");

    const originalSlotNode = editor.nodeMap.get(parent.uuid)?.slots.default[0];
    const subscriber = vi.fn(() => ({
      treeNode: editor.nodeTree[0].slots.default[0],
      slotNode: editor.nodeMap.get(parent.uuid)?.slots.default[0],
      mappedNode: editor.nodeMap.get(node.uuid),
    }));
    const unsubscribe = editor.subscribe(subscriber);
    try {
      await field.trigger("keydown", { key: "Escape" });
      const snapshot = subscriber.mock.results.at(-1)?.value;
      expect(snapshot?.treeNode.props).toMatchObject(expected);
      expect(snapshot?.slotNode).not.toBe(originalSlotNode);
      expect(snapshot?.slotNode).toBe(snapshot?.mappedNode);
      expect(editor.nodeMap.get(parent.uuid)?.slots.default[0]).toBe(snapshot?.mappedNode);
    } finally {
      unsubscribe();
    }
  });

  it("edits fallback text into the requested locale without modifying the base or fallback", async () => {
    const fr = plainTextToRichText("Bonjour");
    const { canvas, richText, editor, node } = mountCanvas(true, content, {
      locale: "fr-CA",
      fallbackLocale: "fr",
      translations: { fr },
      messages: { edit: "Modifier le texte", textbox: "Texte enrichi" },
    });
    expect(richText.get("p").text()).toBe("Bonjour");
    expect(richText.attributes("aria-label")).toBe("Modifier le texte");
    await richText.trigger("dblclick");
    await vi.waitFor(() => expect(canvas.find(".tiptap").exists()).toBe(true));
    const field = canvas.get(".tiptap");
    expect(field.attributes("aria-label")).toBe("Texte enrichi");
    expect(field.text()).toBe("Bonjour");
    (field.element as HTMLElement & { editor: Editor }).editor.commands.insertContent(" à tous");
    await field.trigger("keydown", { key: "Escape" });

    const stored = editor.nodeMap.get(node.uuid)?.props;
    expect(stored.content).toEqual(content);
    expect(stored.translations.fr).toEqual(fr);
    expect(stored.translations["fr-CA"]).toMatchObject(plainTextToRichText("Bonjour à tous"));
    expect(richText.emitted("update:translations")).toEqual([[stored.translations]]);
    expect(richText.emitted("update:content")).toBeUndefined();
  });

  it("saves the open draft to its original locale if the active locale changes", async () => {
    const translations = { fr: plainTextToRichText("Bonjour"), it: plainTextToRichText("Ciao") };
    const { canvas, richText, editor, node } = mountCanvas(true, content, { locale: "fr", translations });
    await richText.trigger("dblclick");
    await vi.waitFor(() => expect(canvas.find(".tiptap").exists()).toBe(true));
    const field = canvas.get(".tiptap");
    (field.element as HTMLElement & { editor: Editor }).editor.commands.insertContent(" à tous");
    await canvas.setProps({ craftNode: { ...node, props: { ...node.props, locale: "it" } } });
    expect(canvas.find(".tiptap").exists()).toBe(false);
    expect(richText.get("p").text()).toBe("Ciao");
    const stored = editor.nodeMap.get(node.uuid)?.props.translations;
    expect(stored.fr).toMatchObject(plainTextToRichText("Bonjour à tous"));
    expect(stored.it).toEqual(translations.it);
  });

  it("emits slot-bound translations without storing the unedited variants on the node", async () => {
    const it = plainTextToRichText("Ciao");
    const fr = plainTextToRichText("Bonjour");
    const es = plainTextToRichText("Hola");
    const { canvas, richText, editor, node } = mountCanvas(true, content, { locale: "fr", translations: { it } });
    await canvas.setProps({
      craftNode: { ...node, slotsPropsPropsMap: { data: { translations: "$.variants" } } },
      context: { data: { variants: { fr, es } } },
    });
    await richText.trigger("dblclick");
    await vi.waitFor(() => expect(canvas.find(".tiptap").exists()).toBe(true));
    const field = canvas.get(".tiptap");
    expect(field.text()).toBe("Bonjour");
    (field.element as HTMLElement & { editor: Editor }).editor.commands.insertContent(" à tous");
    await field.trigger("keydown", { key: "Escape" });

    const stored = editor.nodeMap.get(node.uuid)?.props.translations;
    expect(stored.fr).toMatchObject(plainTextToRichText("Bonjour à tous"));
    expect(stored).toEqual({ it, fr: stored.fr });
    expect(richText.emitted("update:translations")).toEqual([[{ it, fr: stored.fr, es }]]);
  });

  it.each([undefined, ""])("saves to the fallback locale when the requested locale is %j", async (locale) => {
    const fr = plainTextToRichText("Bonjour");
    const { canvas, richText, editor, node } = mountCanvas(true, content, {
      locale,
      fallbackLocale: "fr",
      translations: { fr },
    });
    await richText.trigger("dblclick");
    await vi.waitFor(() => expect(canvas.find(".tiptap").exists()).toBe(true));
    const field = canvas.get(".tiptap");
    expect(field.text()).toBe("Bonjour");
    (field.element as HTMLElement & { editor: Editor }).editor.commands.insertContent(" à tous");
    await field.trigger("keydown", { key: "Escape" });

    const stored = editor.nodeMap.get(node.uuid)?.props;
    expect(stored.content).toEqual(content);
    expect(stored.translations.fr).toMatchObject(plainTextToRichText("Bonjour à tous"));
    expect(richText.emitted("update:translations")).toEqual([[stored.translations]]);
    expect(richText.emitted("update:content")).toBeUndefined();
  });

  it("uses the localized load error when the editor chunk fails", async () => {
    vi.mocked(loadRichTextEditor).mockRejectedValueOnce(new Error("Chunk failed"));
    const { richText } = mountCanvas(true, content, { messages: { loadError: "Impossible de charger l’éditeur" } });
    await richText.trigger("dblclick");
    await flushPromises();
    expect(richText.get('[role="alert"]').text()).toBe("Impossible de charger l’éditeur");
  });

  it("keeps the viewer and dragging available when the editor chunk cannot load", async () => {
    vi.mocked(loadRichTextEditor).mockRejectedValueOnce(
      new Error("Chunk failed"),
    );
    const { richText, editor } = mountCanvas(true);
    await richText.trigger("dblclick");
    await flushPromises();
    expect(richText.get('[role="alert"]').text()).toContain(
      "Double-click to retry",
    );
    expect(richText.get(".v-craft-rich-text").text()).toBe("Original");
    expect(editor.draggingDisabled).toBe(false);
  });

  it("stores characters typed without a pause after the first opening", async () => {
    const actual = await vi.importActual<
      typeof import("../../src/components/lazyRichTextEditor")
    >("../../src/components/lazyRichTextEditor");
    vi.mocked(loadRichTextEditor).mockImplementationOnce(
      () =>
        new Promise((resolve) =>
          setTimeout(() => resolve(actual.loadRichTextEditor()), 30),
        ),
    );
    const { canvas, richText, editor, node } = mountCanvas(true);
    (richText.element as HTMLElement).focus();
    await richText.trigger("keydown", { key: "Enter" });
    for (const key of ["h", "i"]) {
      await richText.trigger("keydown", { key });
    }
    await vi.waitFor(() =>
      expect(canvas.find(".tiptap").exists()).toBe(true),
    );
    await vi.waitFor(() =>
      expect(canvas.get(".tiptap").text()).toBe("Originalhi"),
    );
    await canvas.get(".tiptap").trigger("keydown", { key: "Escape" });
    expect(editor.nodeMap.get(node.uuid)?.props.content).toMatchObject({
      content: [{ content: [{ text: "Originalhi" }] }],
    });
  });

  it("stores characters typed without a pause after a later opening", async () => {
    const { canvas, richText, editor, node } = mountCanvas(true);
    (richText.element as HTMLElement).focus();
    await richText.trigger("keydown", { key: "Enter" });
    await vi.waitFor(() =>
      expect(canvas.find(".tiptap").exists()).toBe(true),
    );
    await canvas.get(".tiptap").trigger("keydown", { key: "Escape" });
    await vi.waitFor(() =>
      expect(window.document.activeElement).toBe(richText.element),
    );

    await richText.trigger("keydown", { key: "Enter" });
    await richText.trigger("keydown", { key: "x" });
    await vi.waitFor(() =>
      expect(canvas.get(".tiptap").text()).toBe("Originalx"),
    );
    await canvas.get(".tiptap").trigger("keydown", { key: "Escape" });
    expect(editor.nodeMap.get(node.uuid)?.props.content).toMatchObject({
      content: [{ content: [{ text: "Originalx" }] }],
    });
  });

  it("renders the site language from the context without storing it on the node", async () => {
    const translations = { de: plainTextToRichText("Hallo"), en: plainTextToRichText("Hello") };
    const { richText, editor, node } = mountCanvas(
      false,
      content,
      { translations },
      { locale: "de", fallbackLocale: "en", messages: { edit: "Bearbeiten" } },
    );
    expect(richText.get(".v-craft-rich-text p").text()).toBe("Hallo");
    const stored = editor.nodeMap.get(node.uuid)?.props;
    expect(stored).not.toHaveProperty("locale");
    expect(stored).not.toHaveProperty("fallbackLocale");
    expect(stored).not.toHaveProperty("messages");
  });

  it("lets a node property win over the context", async () => {
    const translations = { de: plainTextToRichText("Hallo"), en: plainTextToRichText("Hello") };
    const { richText } = mountCanvas(
      false,
      content,
      { translations, locale: "en" },
      { locale: "de" },
    );
    expect(richText.get(".v-craft-rich-text p").text()).toBe("Hello");
  });

  it("offers theme tokens and interface texts from the context", async () => {
    const { canvas, richText } = mountCanvas(
      true,
      content,
      undefined,
      { colorTokens: ["brand"], messages: { textbox: "Texte enrichi", edit: "Modifier le texte" } },
    );
    expect(richText.attributes("aria-label")).toBe("Modifier le texte");
    await richText.trigger("dblclick");
    await vi.waitFor(() => expect(canvas.find(".tiptap").exists()).toBe(true));
    expect(canvas.get(".tiptap").attributes("aria-label")).toBe("Texte enrichi");
    const field = canvas.get(".tiptap");
    (field.element as HTMLElement & { editor: Editor }).editor.commands.setTextSelection({ from: 1, to: 9 });
    const colorSelect = () => canvas.find('select[aria-label="Theme color"]');
    await vi.waitFor(() => expect(colorSelect().exists()).toBe(true));
    expect(colorSelect().findAll("option").map((o) => o.attributes("value"))).toEqual(["", " ", "brand"]);
  });

  it("shows the edited language and marks languages without a text", async () => {
    const translations = { en: plainTextToRichText("Hello") };
    const { canvas, richText } = mountCanvas(
      true,
      content,
      { translations },
      { locale: "de", fallbackLocale: "en", languages: ["de", "en", "fr"] },
    );
    await richText.trigger("dblclick");
    await vi.waitFor(() =>
      expect(canvas.find('select[aria-label="Language"]').exists()).toBe(true),
    );
    const select = canvas.get('select[aria-label="Language"]');
    expect((select.element as HTMLSelectElement).value).toBe("de");
    expect(select.findAll("option").map((o) => o.text())).toEqual([
      "Default",
      "de (no text)",
      "en",
      "fr (no text)",
    ]);
  });

  it("switches the edited language and stores each draft under its locale", async () => {
    const en = plainTextToRichText("Hello");
    const { canvas, richText, editor, node } = mountCanvas(
      true,
      content,
      { translations: { en } },
      { locale: "de", fallbackLocale: "en", languages: ["de", "en"] },
    );
    await richText.trigger("dblclick");
    await vi.waitFor(() => expect(canvas.find(".tiptap").exists()).toBe(true));
    const field = canvas.get(".tiptap");
    expect(field.text()).toBe("Hello");
    (field.element as HTMLElement & { editor: Editor }).editor.commands.insertContent("!");
    await canvas.get('select[aria-label="Language"]').setValue("en");
    expect(canvas.get(".tiptap").text()).toBe("Hello");
    (field.element as HTMLElement & { editor: Editor }).editor.commands.insertContent("?");
    await field.trigger("keydown", { key: "Escape" });

    const stored = editor.nodeMap.get(node.uuid)?.props;
    expect(stored.translations.de).toMatchObject(plainTextToRichText("Hello!"));
    expect(stored.translations.en).toMatchObject(plainTextToRichText("Hello?"));
    expect(richText.emitted("update:translations")).toBeTruthy();
  });
});
