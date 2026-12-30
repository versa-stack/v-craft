import { enableAutoUnmount, flushPromises, mount } from "@vue/test-utils";
import type { Editor } from "@tiptap/core";
import { freshStores } from "../helpers";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createSSRApp, h, ref } from "vue";
import { renderToString } from "vue/server-renderer";
import CraftComponentRichText from "../../src/components/CraftComponentRichText.vue";
import CraftNodeEditor from "../../src/components/CraftNodeEditor.vue";
import { loadRichTextEditor } from "../../src/components/lazyRichTextEditor";
import CraftNodeResolver from "../../src/lib/CraftNodeResolver";
import type { CraftNode } from "../../src/lib/craftNode";
import {
  createEmptyRichTextDocument,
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

function mountCanvas(enabled: boolean, document = content) {
  const stores = freshStores();
  const editor = stores.editor;
  if (enabled) editor.enable();
  const node: CraftNode = {
    uuid: "rich-text",
    componentName: "CraftComponentRichText",
    props: { content: document },
    slots: {},
  };
  editor.nodeMap.set(node.uuid, node);
  const resolver = ref(new CraftNodeResolver(defaultResolvers));
  const canvas = mount(CraftNodeEditor, {
    attachTo: window.document.body,
    props: { craftNode: node },
    global: {
      components: { CraftComponentRichText },
      provide: { ...stores.provide, resolver },
    },
  });
  return {
    canvas,
    editor,
    node,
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
});
