import { describe, expect, it } from "vitest";
import { renderToString as renderVueToString } from "@vue/server-renderer";
import { renderToString as renderReactToString } from "react-dom/server";
import { createSSRApp, defineComponent, Fragment, h } from "vue";
import { createElement, type ComponentType, type ReactNode } from "react";
import type {
  CraftNode,
  CraftNodeDatasource,
  RichTextDocument,
} from "@versa-stack/craft-core";
import {
  CraftCanvas,
  CraftComponentRichText,
  CraftComponentSimpleText,
  CraftStaticRenderer,
  renderCraftNodesToVNodes,
} from "@versa-stack/v-craft";
import { CraftNodeTree, RichTextView } from "../src/index";
import CraftContainerExample from "../../../docs/components/CraftContainerExample.vue";
import CraftListExample from "../../../docs/components/CraftListExample.vue";
import { demoContent } from "../../../docs/components/demo/editor-app/demo-content";
import { resolverMap as docsResolverMap } from "../../../docs/components/demo/editor-app/resolvermap";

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
          ? // Vue's template interpolation keeps trailing whitespace.
            (n.textContent || "").replace(/\s+$/, "")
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

  it("falls back to a stored name like the Vue renderer and keeps the rest", async () => {
    // The Vue renderer (renderCraftNodesToVNodes) creates the element a
    // stored name gives for a node no resolver entry covers, attributes and
    // children included; a refused name would leave only the children.
    const withUnknown: CraftNode[] = [
      {
        uuid: "page",
        componentName: "main",
        props: {},
        slots: {
          default: [
            {
              uuid: "mystery",
              componentName: "does-not-exist",
              props: { content: "mystery text" },
              slots: {
                default: [
                  {
                    uuid: "inner",
                    componentName: "em",
                    props: {},
                    slots: {},
                  },
                ],
              },
            },
            {
              uuid: "after",
              componentName: "PlainText",
              props: { content: "After" },
              slots: {},
            },
          ],
        },
      },
    ];
    const vueHtml = await renderVueToString(
      createSSRApp({
        render: () =>
          h(
            Fragment,
            null,
            renderCraftNodesToVNodes(withUnknown, {
              resolverMap: vueResolverMap,
              componentRegistry: { PlainText: VueText },
            }),
          ),
      }),
    );
    const reactHtml = renderReactToString(
      createElement(CraftNodeTree, {
        nodes: withUnknown,
        resolverMap: reactResolverMap,
      }),
    );
    expect(vueHtml).toContain("<does-not-exist");
    expect(reactHtml).toContain("<does-not-exist");
    expect(reactHtml).toContain("<em");
    expect(reactHtml).toContain("After");
    expect(normalize(reactHtml)).toBe(normalize(vueHtml));
  });

  it("keeps the children of an unregistered node whose name is refused", async () => {
    // "script" is a stored name no element may take: the Vue renderer leaves
    // only the children — React does the same.
    const refused: CraftNode[] = [
      {
        uuid: "bad",
        componentName: "script",
        props: {},
        slots: {
          default: [{ uuid: "k", componentName: "em", props: {}, slots: {} }],
        },
      },
    ];
    const vueHtml = await renderVueToString(
      createSSRApp({
        render: () =>
          h(
            Fragment,
            null,
            renderCraftNodesToVNodes(refused, { resolverMap: vueResolverMap }),
          ),
      }),
    );
    const reactHtml = renderReactToString(
      createElement(CraftNodeTree, {
        nodes: refused,
        resolverMap: reactResolverMap,
      }),
    );
    expect(reactHtml).toContain("<em");
    expect(reactHtml).not.toContain("<script");
    expect(normalize(reactHtml)).toBe(normalize(vueHtml));
  });

  // The page tree the docs' demo editor ships, rendered by both renderers.
  it("renders the docs demo tree identically, scoped slot props included", async () => {
    const ReactContainer: ComponentType<{
      header?: ReactNode;
      body?: ReactNode;
    }> = (props) =>
      createElement(
        "div",
        { className: "my-4 flex flex-col gap-6 shadow-md" },
        createElement(
          "header",
          {
            className:
              "border-b border-slate-200 pb-4 mb-4 font-semibold min-h-8",
          },
          props.header,
        ),
        createElement("main", { className: "min-h-16" }, props.body),
      );

    const ReactList: ComponentType<{
      items?: { title: string; description: string }[];
      children?: (slotProps: Record<string, unknown>) => ReactNode;
    }> = (props) =>
      createElement(
        "ul",
        { className: "craft-list-example" },
        (
          props.items || [
            {
              title: "First item",
              description: "Description for the first item.",
            },
            {
              title: "Second item",
              description: "Description for the second item.",
            },
            {
              title: "Third item",
              description: "Description for the third item.",
            },
          ]
        ).map((item, index) =>
          createElement(
            "li",
            { key: index },
            props.children?.({ item, index }),
          ),
        ),
      );

    const ReactSimpleText: ComponentType<{
      content?: string;
      componentName?: string;
    }> = (props) =>
      createElement(
        props.componentName || "div",
        { className: "pre-wrap" },
        props.content,
      );

    const reactDocsResolverMap = {
      ...docsResolverMap,
      CraftContainerExample: {
        componentName: "CraftContainerExample",
        component: ReactContainer,
        slots: ["header", "body"],
      },
      CraftListExample: {
        componentName: "CraftListExample",
        component: ReactList,
        slots: ["default"],
        slotsProps: { default: ["item", "index"] },
      },
      CraftComponentSimpleText: {
        componentName: "CraftComponentSimpleText",
        component: ReactSimpleText,
      },
    };

    // The docs demo omits `slots` on leaf nodes; the editor fills it through
    // buildCraftNodeTree — do the same for both renderers' input.
    const withSlots = (nodes: CraftNode[]): CraftNode[] =>
      nodes.map((n) => ({
        ...n,
        slots: Object.fromEntries(
          Object.entries(n.slots || {}).map(([name, children]) => [
            name,
            withSlots(children),
          ]),
        ),
      }));
    const demoTree = withSlots(demoContent as CraftNode[]);

    const app = createSSRApp(CraftStaticRenderer, {
      nodes: demoTree,
      resolverMap: docsResolverMap,
    });
    app.component("CraftCanvas", CraftCanvas);
    app.component("CraftContainerExample", CraftContainerExample);
    app.component("CraftListExample", CraftListExample);
    app.component("CraftComponentSimpleText", CraftComponentSimpleText);
    const vueHtml = await renderVueToString(app);
    const reactHtml = renderReactToString(
      createElement(CraftNodeTree, {
        nodes: demoTree,
        resolverMap: reactDocsResolverMap,
      }),
    );
    // The scoped-slot list items resolve their titles in both renderers.
    expect(reactHtml).toContain("First item");
    expect(vueHtml).toContain("First item");
    expect(normalize(reactHtml)).toBe(normalize(vueHtml));
  });
});
