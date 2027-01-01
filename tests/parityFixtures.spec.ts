import { readFileSync } from "node:fs";
import path from "node:path";
import { renderToString } from "@vue/server-renderer";
import { describe, expect, it } from "vitest";
import { createSSRApp, defineComponent, Fragment, h } from "vue";
import { normalize } from "../packages/craft-core/fixtures/normalize.js";
import CraftContainerExample from "../docs/components/CraftContainerExample.vue";
import CraftListExample from "../docs/components/CraftListExample.vue";
import CraftCanvas from "../src/components/CraftCanvas.vue";
import CraftStaticRenderer from "../src/components/CraftStaticRenderer.vue";
import { renderCraftNodesToVNodes } from "../src/lib/renderCraftNodes";
import { defaultResolvers } from "../src/resolvers/default";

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

const resolverMap = {
  ...Object.fromEntries(["main", "div", "footer", "ul", "li"].map((name) => [name, { componentName: name }])),
  CraftCanvas: { componentName: "CraftCanvas", component: CraftCanvas },
  CraftContainerExample: { componentName: "CraftContainerExample", props: [], component: CraftContainerExample, slots: ["header", "body"] },
  CraftListExample: {
    componentName: "CraftListExample", props: [],
    component: CraftListExample,
    slots: ["default"],
    slotsProps: { default: ["item", "index"] },
  },
  TwoColumns: {
    componentName: "TwoColumns", props: ["title"],
    component: TwoColumns,
    slots: ["header", "default", "aside"],
  },
  PlainText: { componentName: "PlainText", props: ["content", "componentName"], elementProps: ["componentName"], component: PlainText },
  CraftComponentRichText: defaultResolvers.CraftComponentRichText,
  CraftComponentSimpleText: defaultResolvers.CraftComponentSimpleText,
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
            h(Fragment, null, renderCraftNodesToVNodes(nodes, { resolverMap })),
        })
      : createSSRApp(CraftStaticRenderer, { nodes, nodeDataMap, resolverMap, richText });
  return renderToString(app);
};

describe("parity fixtures", () => {
  it.each(JSON.parse(read("index.json")) as string[])("renders %s as expected", async (name) => {
    const html = await render(JSON.parse(read(`${name}.json`)));
    expect(normalize(html)).toBe(read(`${name}.html`).trimEnd());
  });
});
