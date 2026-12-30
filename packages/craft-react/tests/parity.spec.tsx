import { describe, expect, it } from "vitest";
import { renderToString as renderVueToString } from "@vue/server-renderer";
import { renderToString as renderReactToString } from "react-dom/server";
import { createSSRApp, defineComponent, h } from "vue";
import { createElement, type ComponentType, type ReactNode } from "react";
import type {
  CraftNode,
  CraftNodeDatasource,
  RichTextDocument,
} from "@versa-stack/craft-core";
import {
  CraftComponentRichText,
  CraftStaticRenderer,
} from "@versa-stack/v-craft";
import { CraftNodeTree, RichTextView } from "../src/index";

// Two component sets with identical markup: one Vue, one React.

const VueColumns = defineComponent({
  name: "TwoColumns",
  props: {
    header: { type: Object, default: undefined },
    aside: { type: Object, default: undefined },
    title: { type: String, default: undefined },
  },
  setup(props, { slots }) {
    return () =>
      h("section", { class: "cols" }, [
        h("header", [props.title, slots.header?.()]),
        h("div", { class: "main" }, slots.default?.()),
        h("aside", slots.aside?.()),
      ]);
  },
});

const VueText = defineComponent({
  name: "PlainText",
  props: {
    content: { type: String, default: undefined },
    componentName: { type: String, default: undefined },
  },
  setup(props) {
    return () => h(props.componentName || "p", {}, props.content);
  },
});

type SlotProps = {
  title?: string;
  header?: ReactNode;
  aside?: ReactNode;
  children?: ReactNode;
  content?: string;
  componentName?: string;
};

const ReactColumns: ComponentType<SlotProps> = (props) =>
  createElement(
    "section",
    { className: "cols" },
    createElement("header", null, props.title, props.header),
    createElement("div", { className: "main" }, props.children),
    createElement("aside", null, props.aside),
  );

const ReactText: ComponentType<SlotProps> = (props) =>
  createElement(props.componentName || "p", null, props.content);

// CraftComponentRichText wraps the viewer in a plain div — the React side
// mirrors that with RichTextView over the same renderRichTextChildren walk.
const ReactRich: ComponentType<{ content?: RichTextDocument }> = (props) =>
  createElement("div", null, createElement(RichTextView, props));

const vueResolverMap = {
  a: {
    componentName: "TwoColumns",
    component: VueColumns,
    slots: ["header", "default", "aside"],
  },
  b: { componentName: "PlainText", component: VueText },
  c: {
    componentName: "CraftComponentRichText",
    component: CraftComponentRichText,
  },
  d: { componentName: "main" },
};

const reactResolverMap = {
  a: {
    componentName: "TwoColumns",
    component: ReactColumns,
    slots: ["header", "default", "aside"],
  },
  b: { componentName: "PlainText", component: ReactText },
  c: { componentName: "CraftComponentRichText", component: ReactRich },
  d: { componentName: "main" },
};

const doc = {
  type: "doc",
  content: [
    {
      type: "paragraph",
      content: [
        { type: "text", text: "Hello " },
        { type: "text", text: "world", marks: [{ type: "bold" }] },
      ],
    },
    {
      type: "bulletList",
      content: [
        {
          type: "listItem",
          content: [
            { type: "paragraph", content: [{ type: "text", text: "one" }] },
          ],
        },
      ],
    },
  ],
};

const tree: CraftNode[] = [
  {
    uuid: "canvas",
    componentName: "main",
    props: {},
    slots: {
      default: [
        {
          uuid: "cols",
          componentName: "TwoColumns",
          props: { title: "Layout" },
          slots: {
            header: [
              {
                uuid: "h1",
                componentName: "PlainText",
                props: { content: "Head", componentName: "h2" },
                slots: {},
              },
            ],
            default: [
              {
                uuid: "p1",
                componentName: "PlainText",
                props: { content: "Body A" },
                slots: {},
              },
            ],
            aside: [
              {
                uuid: "a1",
                componentName: "PlainText",
                props: { content: "Side" },
                slots: {},
              },
            ],
          },
        },
        {
          uuid: "rt",
          componentName: "CraftComponentRichText",
          props: { content: doc },
          slots: {},
        },
        {
          uuid: "hidden",
          componentName: "PlainText",
          props: { content: "GONE" },
          visible: false,
          slots: {},
        },
      ],
    },
  },
];

const normalize = (html: string): string => {
  const container = document.createElement("div");
  container.innerHTML = html;
  const walk = (el: Element): string => {
    const attrs = [...el.attributes]
      .filter(
        (a) =>
          !a.name.startsWith("data-v-") && !(a.name === "class" && !a.value),
      )
      .map(
        (a) =>
          [
            a.name,
            a.name === "style"
              ? a.value.replace(/\s+/g, "").replace(/;?$/, ";")
              : a.value,
          ] as const,
      )
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, v]) => `${k}="${v}"`)
      .join(" ");
    const kids = [...el.childNodes]
      .map((n) =>
        n.nodeType === 3
          ? n.textContent
          : n.nodeType === 1
            ? walk(n as Element)
            : "",
      )
      .join("");
    return `<${el.tagName.toLowerCase()}${attrs ? " " + attrs : ""}>${kids}</${el.tagName.toLowerCase()}>`;
  };
  return [...container.children].map(walk).join("");
};

describe("React and Vue renderers over one tree", () => {
  it("renderToString output is equal, rich text included", async () => {
    const vueHtml = await renderVueToString(
      createSSRApp(CraftStaticRenderer, {
        nodes: tree,
        resolverMap: vueResolverMap,
      }),
    );
    const reactHtml = renderReactToString(
      createElement(CraftNodeTree, {
        nodes: tree,
        resolverMap: reactResolverMap,
      }),
    );
    expect(normalize(reactHtml)).toBe(normalize(vueHtml));
    expect(reactHtml).toContain("<strong>world</strong>");
  });

  it("renders data-bound lists like the Vue renderer", async () => {
    const withData: CraftNode[] = [
      {
        uuid: "list",
        componentName: "TwoColumns",
        props: {},
        slots: {
          default: [
            {
              uuid: "row",
              componentName: "PlainText",
              props: { content: "x" },
              slots: {},
            },
          ],
        },
      },
    ];
    const nodeDataMap: Record<string, CraftNodeDatasource> = {
      list: { type: "list", list: [{ title: "First" }, { title: "Second" }] },
    };
    // bind row.content to the row's data item
    withData[0].slots.default[0].slotsPropsPropsMap = {
      data: { content: "$.title" },
    };
    const vueHtml = await renderVueToString(
      createSSRApp(CraftStaticRenderer, {
        nodes: withData,
        resolverMap: vueResolverMap,
        nodeDataMap,
      }),
    );
    const reactHtml = renderReactToString(
      createElement(CraftNodeTree, {
        nodes: withData,
        resolverMap: reactResolverMap,
        nodeDataMap,
      }),
    );
    expect(reactHtml).toContain("First");
    expect(reactHtml).toContain("Second");
    expect(normalize(reactHtml)).toBe(normalize(vueHtml));
  });

  it("drops an unknown component like the Vue renderer and keeps the rest", async () => {
    const withUnknown: CraftNode[] = [
      ...tree,
      {
        uuid: "mystery",
        componentName: "does-not-exist",
        props: { content: "mystery text" },
        slots: {},
      },
      {
        uuid: "after",
        componentName: "PlainText",
        props: { content: "After" },
        slots: {},
      },
    ];
    const vueHtml = await renderVueToString(
      createSSRApp(CraftStaticRenderer, {
        nodes: withUnknown,
        resolverMap: vueResolverMap,
      }),
    );
    const reactHtml = renderReactToString(
      createElement(CraftNodeTree, {
        nodes: withUnknown,
        resolverMap: reactResolverMap,
      }),
    );
    expect(vueHtml).not.toContain("mystery text");
    expect(reactHtml).not.toContain("mystery text");
    expect(reactHtml).toContain("After");
    expect(normalize(reactHtml)).toBe(normalize(vueHtml));
  });
});
