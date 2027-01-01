import { mount } from "@vue/test-utils";
import { freshStores } from "../helpers";
import { v4 as uuidv4 } from "uuid";
import { beforeEach, describe, expect, it } from "vitest";
import { ref } from "vue";
import CraftStaticRenderer from "../../src/components/CraftStaticRenderer.vue";
import CraftNodeStatic from "../../src/components/CraftNodeStatic.vue";
import CraftCanvas from "../../src/components/CraftCanvas.vue";
import CraftNodeEditor from "../../src/components/CraftNodeEditor.vue";
import CraftNodeViewer from "../../src/components/CraftNodeViewer.vue";
import CraftComponentSimpleText from "../../src/components/CraftComponentSimpleText.vue";
import { CraftNode } from "../../src/lib/craftNode";
import CraftNodeResolver, {
  CraftNodeResolverMap,
} from "../../src/lib/CraftNodeResolver";
import { defaultResolvers } from "../../src/resolvers/default";

const resolverMap: CraftNodeResolverMap<any> = {
  CraftCanvas: { componentName: "CraftCanvas", component: CraftCanvas },
  CraftComponentSimpleText: defaultResolvers.CraftComponentSimpleText,
};

const makeTextNode = (fromPath: string): CraftNode => ({
  uuid: uuidv4(),
  componentName: "CraftComponentSimpleText",
  props: { componentName: "span" },
  slots: {},
  slotsPropsPropsMap: {
    data: { content: fromPath },
  },
});

describe("node data context mapping", () => {
  let stores: ReturnType<typeof freshStores>;
  beforeEach(() => {
    stores = freshStores();
  });

  it("maps a single-item datasource into a descendant's props via JSONPath", () => {
    const textNode = makeTextNode("$.title");
    const wrapperNode: CraftNode = {
      uuid: uuidv4(),
      componentName: "CraftCanvas",
      props: { componentName: "div" },
      slots: { default: [textNode] },
    };

    const wrapper = mount(CraftStaticRenderer, {
      props: {
        nodes: [wrapperNode],
        resolverMap,
        nodeDataMap: {
          [wrapperNode.uuid]: { type: "single", item: { title: "Alice" } },
        },
      },
      global: {
        components: { CraftStaticRenderer, CraftNodeStatic, CraftCanvas, CraftComponentSimpleText },
      },
    });

    expect(wrapper.text()).toBe("Alice");
  });

  it("does not spread unmapped item fields onto a child's props", () => {
    const textNode: CraftNode = {
      uuid: uuidv4(),
      componentName: "CraftComponentSimpleText",
      props: { componentName: "span", content: "static" },
      slots: {},
    };
    const wrapperNode: CraftNode = {
      uuid: uuidv4(),
      componentName: "CraftCanvas",
      props: { componentName: "div" },
      slots: { default: [textNode] },
    };

    const wrapper = mount(CraftStaticRenderer, {
      props: {
        nodes: [wrapperNode],
        resolverMap,
        nodeDataMap: {
          [wrapperNode.uuid]: { type: "single", item: { content: "leaked" } },
        },
      },
      global: {
        components: { CraftStaticRenderer, CraftNodeStatic, CraftCanvas, CraftComponentSimpleText },
      },
    });

    expect(wrapper.text()).toBe("static");
  });

  it("maps each list item into its own clone via JSONPath, not a shared value", () => {
    const textNode = makeTextNode("$.title");
    const wrapperNode: CraftNode = {
      uuid: uuidv4(),
      componentName: "CraftCanvas",
      props: { componentName: "div" },
      slots: { default: [textNode] },
    };

    const wrapper = mount(CraftStaticRenderer, {
      props: {
        nodes: [wrapperNode],
        resolverMap,
        nodeDataMap: {
          [wrapperNode.uuid]: {
            type: "list",
            list: [{ title: "Alice" }, { title: "Bob" }],
          },
        },
      },
      global: {
        components: { CraftStaticRenderer, CraftNodeStatic, CraftCanvas, CraftComponentSimpleText },
      },
    });

    const texts = wrapper.findAllComponents({ name: "CraftComponentSimpleText" })
      .map((c) => c.text());
    expect(texts).toEqual(["Alice", "Bob"]);
  });

  it("repeats a node over a list inside each item of its enclosing list", () => {
    const valueNode = makeTextNode("$.name");
    const inner: CraftNode = {
      uuid: uuidv4(),
      componentName: "CraftCanvas",
      props: { componentName: "div" },
      slots: { default: [valueNode] },
      dataItems: "$.values",
    };
    const outer: CraftNode = {
      uuid: uuidv4(),
      componentName: "CraftCanvas",
      props: { componentName: "div" },
      slots: { default: [inner] },
    };

    const wrapper = mount(CraftStaticRenderer, {
      props: {
        nodes: [outer],
        resolverMap,
        nodeDataMap: {
          [outer.uuid]: {
            type: "list",
            list: [{ values: [{ name: "A" }, { name: "B" }] }, { values: [{ name: "C" }] }],
          },
        },
      },
      global: {
        components: { CraftStaticRenderer, CraftNodeStatic, CraftCanvas, CraftComponentSimpleText },
      },
    });

    const texts = wrapper.findAllComponents({ name: "CraftComponentSimpleText" })
      .map((c) => c.text());
    expect(texts).toEqual(["A", "B", "C"]);
  });

  it("resolves node data through the live editor (CraftNodeViewer preview path)", () => {
    const editor = stores.editor;
    const textNode = makeTextNode("$.title");
    const wrapperNode: CraftNode = {
      uuid: uuidv4(),
      componentName: "CraftCanvas",
      props: { componentName: "div" },
      slots: { default: [textNode] },
    };

    editor.setNodes([wrapperNode]);
    editor.setNodeData(wrapperNode.uuid, {
      type: "list",
      list: [{ title: "Alice" }, { title: "Bob" }],
    });

    const resolver = ref(new CraftNodeResolver(resolverMap));
    const wrapper = mount(CraftNodeEditor, {
      props: { craftNode: editor.nodeMap.get(wrapperNode.uuid)! },
      global: {
        components: { CraftNodeViewer, CraftCanvas, CraftComponentSimpleText },
        provide: { ...stores.provide, resolver },
      },
    });

    // CraftNodeEditor renders the data-bound preview (via CraftNodeViewer)
    // alongside the original static template child, by design - scope the
    // assertion to the preview clones.
    const texts = wrapper
      .findAllComponents({ name: "CraftNodeViewer" })
      .map((c) => c.text());
    expect(texts).toEqual(["Alice", "Bob"]);
  });

  it("a configured mapping overrides a static prop value for that same key", () => {
    // e.g. the Text blueprint's baked-in placeholder content shouldn't
    // shadow a mapping the user deliberately configured for that same prop.
    const textNode: CraftNode = {
      uuid: uuidv4(),
      componentName: "CraftComponentSimpleText",
      props: { componentName: "span", content: "Placeholder" },
      slots: {},
      slotsPropsPropsMap: { data: { content: "$.title" } },
    };
    const wrapperNode: CraftNode = {
      uuid: uuidv4(),
      componentName: "CraftCanvas",
      props: { componentName: "div" },
      slots: { default: [textNode] },
    };

    const wrapper = mount(CraftStaticRenderer, {
      props: {
        nodes: [wrapperNode],
        resolverMap,
        nodeDataMap: {
          [wrapperNode.uuid]: { type: "single", item: { title: "Alice" } },
        },
      },
      global: {
        components: { CraftStaticRenderer, CraftNodeStatic, CraftCanvas, CraftComponentSimpleText },
      },
    });

    expect(wrapper.text()).toBe("Alice");
  });
});
