import { defaultConfig, plugin } from "@formkit/vue";
import { enableAutoUnmount, mount } from "@vue/test-utils";
import { afterEach, expect, it } from "vitest";
import { commands } from "vitest/browser";
import * as components from "../../src/components";
import CraftEditor from "../../src/components/CraftEditor.vue";
import { defaultResolvers } from "../../src/resolvers/default";
import { freshStores } from "../helpers";

declare module "vitest/browser" {
  interface BrowserCommands {
    retype: (inIframe: boolean, where: string, text: string) => Promise<void>;
  }
}

enableAutoUnmount(afterEach);

const cases = [false, true].flatMap((inIframe) =>
  ["canvas", "inspector"].flatMap((where) =>
    [true, false].map((translated) => ({
      frame: inIframe ? "iframe" : "inline",
      kind: translated ? "translated" : "untranslated",
      inIframe,
      where,
      translated,
    })),
  ),
);

it.each(cases)(
  "stores what is typed in the $where: $kind plain text, $frame",
  async ({ inIframe, where, translated }) => {
    const { editor, provide } = freshStores();
    editor.enable();
    const node = {
      uuid: "plain",
      componentName: "CraftComponentSimpleText",
      props: {
        content: "Base",
        componentName: "p",
        ...(translated ? { translations: { de: "Anfang", en: "Start" } } : {}),
      },
      slots: {},
    };
    editor.setNodes([node]);
    const wrapper = mount(CraftEditor, {
      attachTo: document.body,
      props: {
        config: { resolverMap: defaultResolvers, blueprintsLibrary: { groups: {} } },
        richText: { locale: "de" },
        ...(inIframe ? { iframe: {} } : {}),
      },
      global: { components, plugins: [[plugin, defaultConfig]], provide },
    });

    await commands.retype(inIframe, where, "Neu getippt");

    await expect
      .poll(() => editor.nodeMap.get("plain")?.props)
      .toMatchObject(
        translated
          ? { content: "Base", translations: { de: "Neu getippt", en: "Start" } }
          : { content: "Neu getippt" },
      );
    const canvas = inIframe ? wrapper.element.ownerDocument.querySelector("iframe")?.contentDocument : document;
    await expect
      .poll(() => canvas?.querySelector('[data-craft-uuid="plain"]')?.textContent?.trim())
      .toBe("Neu getippt");
  },
);
