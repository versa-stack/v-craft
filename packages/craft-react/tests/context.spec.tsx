import { describe, expect, it } from "vitest";
import { renderToString as renderVueToString } from "@vue/server-renderer";
import { renderToString as renderReactToString } from "react-dom/server";
import { createSSRApp } from "vue";
import { createElement, type ComponentType } from "react";
import {
  shownTextLocale,
  type CraftNode,
  type RichTextContext,
  type RichTextDocument,
} from "@versa-stack/craft-core";
import {
  CraftComponentRichText,
  CraftComponentSimpleText,
  CraftStaticRenderer,
} from "@versa-stack/v-craft";
import {
  CraftNodeTree,
  CraftRichTextContext,
  RichTextView,
  useRichTextContext,
} from "../src/index";

// React twins of the two text components, reading the site context as the
// Vue components read the vCraftRichTextKey injection.
const ReactSimpleText: ComponentType<Record<string, unknown>> = (props) => {
  const site = useRichTextContext();
  const shown = shownTextLocale(props, site);
  const translations = props.translations as Record<string, string> | undefined;
  const text = (shown && translations?.[shown]) || (props.content as string);
  return createElement(
    (props.componentName as string) || "div",
    { className: "pre-wrap" },
    text,
  );
};

const ReactRich: ComponentType<Record<string, unknown>> = (props) =>
  createElement("div", null, createElement(RichTextView, props));

const vueResolverMap = {
  s: {
    componentName: "CraftComponentSimpleText",
    component: CraftComponentSimpleText,
  },
  r: {
    componentName: "CraftComponentRichText",
    component: CraftComponentRichText,
  },
};

const reactResolverMap = {
  s: {
    componentName: "CraftComponentSimpleText",
    component: ReactSimpleText,
  },
  r: {
    componentName: "CraftComponentRichText",
    component: ReactRich,
  },
};

const doc = (text: string): RichTextDocument => ({
  type: "doc",
  content: [
    { type: "paragraph", content: [{ type: "text", text }] },
  ],
});

const simpleNode: CraftNode = {
  uuid: "s1",
  componentName: "CraftComponentSimpleText",
  props: {
    componentName: "p",
    content: "Hello",
    translations: { en: "Hello", de: "Hallo" },
  },
  slots: {},
};

const richNode: CraftNode = {
  uuid: "r1",
  componentName: "CraftComponentRichText",
  props: {
    content: doc("Hello"),
    translations: { en: doc("Hello"), de: doc("Hallo") },
  },
  slots: {},
};

describe("rich text site context", () => {
  it("renders the site language on both renderers", async () => {
    const richText: RichTextContext = {
      locale: "de",
      fallbackLocale: "en",
    };
    const vueHtml = await renderVueToString(
      createSSRApp(CraftStaticRenderer, {
        nodes: [simpleNode, richNode],
        resolverMap: vueResolverMap,
        richText,
      }),
    );
    const reactHtml = renderReactToString(
      createElement(CraftNodeTree, {
        nodes: [simpleNode, richNode],
        resolverMap: reactResolverMap,
        richText,
      }),
    );
    expect(vueHtml).toContain("Hallo");
    expect(reactHtml).toContain("Hallo");
    expect(reactHtml).not.toContain(">Hello<");
  });

  it("lets a node's own locale win over the site context", async () => {
    const richText: RichTextContext = { locale: "de" };
    const own = {
      ...simpleNode,
      uuid: "s2",
      props: { ...simpleNode.props, locale: "en" },
    };
    const vueHtml = await renderVueToString(
      createSSRApp(CraftStaticRenderer, {
        nodes: [own],
        resolverMap: vueResolverMap,
        richText,
      }),
    );
    const reactHtml = renderReactToString(
      createElement(CraftNodeTree, {
        nodes: [own],
        resolverMap: reactResolverMap,
        richText,
      }),
    );
    expect(vueHtml).toContain("Hello");
    expect(reactHtml).toContain("Hello");
  });

  it("falls back to the site's fallbackLocale", async () => {
    const richText: RichTextContext = { locale: "fr", fallbackLocale: "en" };
    const reactHtml = renderReactToString(
      createElement(CraftNodeTree, {
        nodes: [richNode],
        resolverMap: reactResolverMap,
        richText,
      }),
    );
    expect(reactHtml).toContain("Hello");
  });

  it("resolves theme tokens through the site's resolveToken", async () => {
    const richText: RichTextContext = {
      resolveToken: (kind, token) =>
        kind === "color" && token === "brand" ? "#123456" : undefined,
    };
    const tokenNode: CraftNode = {
      uuid: "r2",
      componentName: "CraftComponentRichText",
      props: {
        content: {
          type: "doc",
          content: [
            {
              type: "paragraph",
              content: [
                {
                  type: "text",
                  text: "branded",
                  marks: [
                    { type: "textStyle", attrs: { color: "brand" } },
                  ],
                },
              ],
            },
          ],
        },
      },
      slots: {},
    };
    const vueHtml = await renderVueToString(
      createSSRApp(CraftStaticRenderer, {
        nodes: [tokenNode],
        resolverMap: vueResolverMap,
        richText,
      }),
    );
    const reactHtml = renderReactToString(
      createElement(CraftNodeTree, {
        nodes: [tokenNode],
        resolverMap: reactResolverMap,
        richText,
      }),
    );
    expect(vueHtml).toContain("#123456");
    expect(reactHtml).toContain("#123456");
  });

  it("merges an outer provider with the tree's own richText prop", () => {
    const html = renderReactToString(
      createElement(
        CraftRichTextContext.Provider,
        {
          value: {
            locale: "fr",
            fallbackLocale: "en",
            resolveToken: () => "#000",
          } satisfies RichTextContext,
        },
        createElement(CraftNodeTree, {
          nodes: [simpleNode],
          resolverMap: reactResolverMap,
          richText: { locale: "de" },
        }),
      ),
    );
    expect(html).toContain("Hallo");
  });
});
