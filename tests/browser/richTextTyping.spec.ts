import { enableAutoUnmount, mount } from "@vue/test-utils";
import { afterEach, expect, it, vi } from "vitest";
import { commands, userEvent } from "vitest/browser";
import CraftComponentRichText from "../../src/components/CraftComponentRichText.vue";
import CraftDropIndicator from "../../src/components/CraftDropIndicator.vue";
import CraftFrame from "../../src/components/CraftFrame.vue";
import CraftNodeEditor from "../../src/components/CraftNodeEditor.vue";
import CraftNodeViewer from "../../src/components/CraftNodeViewer.vue";
import { plainTextToRichText, richTextDocumentToPlainText, type RichTextDocument } from "../../src/lib/richText";
import { defaultResolvers } from "../../src/resolvers/default";
import { freshStores } from "../helpers";

declare module "vitest/browser" {
  interface BrowserCommands {
    openAndType: (inIframe: boolean, how: string, text: string, delay: number) => Promise<void>;
  }
}

/** Makes the next load of the editor as slow as fetching its chunk. */
const chunk = vi.hoisted(() => ({ delay: 0 }));
vi.mock("../../src/components/lazyRichTextEditor", async (importOriginal) => {
  const original = await importOriginal<typeof import("../../src/components/lazyRichTextEditor")>();
  return {
    ...original,
    loadRichTextEditor: async () => {
      await new Promise((resolve) => setTimeout(resolve, chunk.delay));
      return original.loadRichTextEditor();
    },
  };
});

enableAutoUnmount(afterEach);

const cases = [false, true].flatMap((inIframe) =>
  [true, false].flatMap((first) =>
    ["Enter", "double click"].flatMap((how) =>
      [10, 30, 60, 100].map((delay) => ({
        canvas: inIframe ? "iframe" : "inline",
        opening: first ? "first" : "later",
        inIframe,
        first,
        how,
        delay,
      })),
    ),
  ),
);

it.each(cases)(
  "keeps every key: $canvas, $opening opening, $how, $delay ms between keys",
  async ({ inIframe, first, how, delay }) => {
    const { editor, provide } = freshStores();
    editor.enable();
    const node = {
      uuid: "rich",
      componentName: "CraftComponentRichText",
      props: { content: plainTextToRichText("Start ") },
      slots: {},
    };
    editor.setNodes([node]);
    editor.selectNode(node);
    mount(CraftFrame, {
      attachTo: document.body,
      props: {
        resolverMap: { CraftComponentRichText: defaultResolvers.CraftComponentRichText },
        ...(inIframe ? { iframe: {} } : {}),
      },
      global: {
        components: {
          CraftNodeEditor,
          CraftNodeViewer,
          CraftComponentRichText,
          Indicator: CraftDropIndicator,
        },
        provide,
      },
    });
    chunk.delay = first ? 300 : 0;

    await commands.openAndType(inIframe, how, "vwky two", delay);
    await userEvent.keyboard("{Escape}");

    await expect
      .poll(() =>
        richTextDocumentToPlainText(editor.nodeMap.get("rich")?.props.content as RichTextDocument),
      )
      .toBe("Start vwky two");
  },
);
