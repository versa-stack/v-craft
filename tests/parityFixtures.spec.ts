import { readFileSync } from "node:fs";
import path from "node:path";
import { renderToString } from "@vue/server-renderer";
import { describe, expect, it } from "vitest";
import { createSSRApp, defineComponent, Fragment, h } from "vue";
import { normalize } from "../packages/craft-core/fixtures/normalize.js";
import CraftContainerExample from "../docs/components/CraftContainerExample.vue";
import CraftListExample from "../docs/components/CraftListExample.vue";
import CraftCanvas from "../src/components/CraftCanvas.vue";
import CraftComponentRichText from "../src/components/CraftComponentRichText.vue";
import CraftComponentSimpleText from "../src/components/CraftComponentSimpleText.vue";
import CraftStaticRenderer from "../src/components/CraftStaticRenderer.vue";
import { renderCraftNodesToVNodes } from "../src/lib/renderCraftNodes";

const dir = path.resolve(__dirname, "../packages/craft-core/fixtures");
const read = (file: string) => readFileSync(path.join(dir, file), "utf-8");

// The components and markup the fixtures' README asks every renderer to provide.
const TwoColumns = defineComponent({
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
  props: {
    content: { type: String, default: undefined },
    componentName: { type: String, default: undefined },
  },
  setup(props) {
    return () => h(props.componentName || "p", {}, props.content);
  },
});

const components = {
  CraftCanvas,
  CraftContainerExample,
  CraftListExample,
  CraftComponentSimpleText,
};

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
  CraftComponentRichText: { componentName: "CraftComponentRichText", component: CraftComponentRichText },
  CraftComponentSimpleText: { componentName: "CraftComponentSimpleText", component: CraftComponentSimpleText },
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
            h(Fragment, null, renderCraftNodesToVNodes(nodes, { resolverMap, componentRegistry: { PlainText } })),
        })
      : createSSRApp(CraftStaticRenderer, { nodes, nodeDataMap, resolverMap, richText });
  Object.entries(components).forEach(([name, component]) => app.component(name, component));
  return renderToString(app);
};

describe("parity fixtures", () => {
  it.each(JSON.parse(read("index.json")) as string[])("renders %s as expected", async (name) => {
    const html = await render(JSON.parse(read(`${name}.json`)));
    expect(normalize(html)).toBe(read(`${name}.html`).trimEnd());
  });
});
