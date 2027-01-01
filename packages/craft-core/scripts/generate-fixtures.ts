// Writes fixtures/<name>.html from fixtures/<name>.json with the Vue renderer.
// Runs inside a v-craft checkout; start it through generate-fixtures.sh.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { renderToString } from "@vue/server-renderer";
import { createSSRApp, defineComponent, Fragment, h } from "vue";
import { it } from "vitest";
import { normalize } from "./normalize.js";
import CraftCanvas from "../../src/components/CraftCanvas.vue";
import CraftComponentRichText from "../../src/components/CraftComponentRichText.vue";
import CraftComponentSimpleText from "../../src/components/CraftComponentSimpleText.vue";
import CraftStaticRenderer from "../../src/components/CraftStaticRenderer.vue";
import { renderCraftNodesToVNodes } from "../../src/lib/renderCraftNodes";
import CraftContainerExample from "../../docs/components/CraftContainerExample.vue";
import CraftListExample from "../../docs/components/CraftListExample.vue";

const dir = process.env.FIXTURES_DIR!;

const TwoColumns = defineComponent({
  name: "TwoColumns",
  props: { title: { type: String, default: undefined } },
  setup(props, { slots }) {
    return () =>
      h("section", { class: "cols" }, [
        h("header", [props.title, slots.header?.()]),
        h("div", { class: "main" }, slots.default?.()),
        h("aside", slots.aside?.()),
      ]);
  },
});

const PlainText = defineComponent({
  name: "PlainText",
  props: {
    content: { type: String, default: undefined },
    componentName: { type: String, default: undefined },
  },
  setup(props) {
    return () => h(props.componentName || "p", {}, props.content);
  },
});

const resolverMap = {
  ...Object.fromEntries(
    ["CraftCanvas", "main", "div", "footer", "ul", "li"].map((name) => [name, { componentName: name }]),
  ),
  CraftContainerExample: { componentName: "CraftContainerExample", slots: ["header", "body"] },
  CraftListExample: {
    componentName: "CraftListExample",
    slots: ["default"],
    slotsProps: { default: ["item", "index"] },
  },
  TwoColumns: {
    componentName: "TwoColumns",
    component: TwoColumns,
    slots: ["header", "default", "aside"],
  },
  PlainText: { componentName: "PlainText", component: PlainText },
  CraftComponentRichText: {
    componentName: "CraftComponentRichText",
    component: CraftComponentRichText,
  },
  CraftComponentSimpleText: {
    componentName: "CraftComponentSimpleText",
    component: CraftComponentSimpleText,
  },
};

const render = (fixture: any) => {
  const { nodes, nodeDataMap, renderer } = fixture;
  const { tokens, ...richText } = fixture.richText ?? {};
  if (tokens) {
    richText.resolveToken = (kind: string, token: string) => tokens[kind]?.[token];
  }
  const app =
    renderer === "nodes"
      ? createSSRApp({
          render: () =>
            h(Fragment, null, renderCraftNodesToVNodes(nodes, {
              resolverMap,
              componentRegistry: { PlainText },
            })),
        })
      : createSSRApp(CraftStaticRenderer, { nodes, nodeDataMap, resolverMap, richText });
  Object.entries({
    CraftCanvas,
    CraftContainerExample,
    CraftListExample,
    CraftComponentSimpleText,
  }).forEach(([name, component]) => app.component(name, component));
  return renderToString(app);
};

it("writes the expected HTML", async () => {
  const names: string[] = JSON.parse(readFileSync(join(dir, "index.json"), "utf-8"));
  for (const name of names) {
    const fixture = JSON.parse(readFileSync(join(dir, `${name}.json`), "utf-8"));
    writeFileSync(join(dir, `${name}.html`), normalize(await render(fixture)) + "\n");
  }
});
