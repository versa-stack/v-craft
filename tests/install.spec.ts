import { describe, expect, it } from "vitest";
import { createSSRApp, h, toValue } from "vue";
import { renderToString } from "vue/server-renderer";
import type { App } from "vue";
import { VCraft } from "../src";
import CraftComponentRichText from "../src/components/CraftComponentRichText.vue";
import { vCraftRichTextKey } from "../src/components/richTextContext";
import { plainTextToRichText } from "../src/lib/richText";

describe("VCraft.install", () => {
  it("registers components on a shim that only forwards component()", () => {
    const registered: Record<string, unknown> = {};
    const shim = {
      component: (name: string, component: unknown) =>
        (registered[name] = component),
    } as unknown as App;
    expect(() => VCraft.install(shim)).not.toThrow();
    expect(Object.keys(registered).length).toBeGreaterThan(0);
  });

  it("provides the rich text context given with app.use(VCraft, ...)", async () => {
    const app = createSSRApp({
      render: () =>
        h(CraftComponentRichText, {
          content: plainTextToRichText("Hello"),
          translations: { de: plainTextToRichText("Hallo") },
        }),
    });
    app.use(VCraft, { richText: { locale: "de" } });
    expect(toValue(app._context.provides[vCraftRichTextKey as symbol])).toEqual({
      locale: "de",
    });
    expect(await renderToString(app)).toContain("<p>Hallo</p>");
  });
});
