import { flushPromises, mount } from "@vue/test-utils";
import { describe, expect, it, vi } from "vitest";
import { defineComponent, h } from "vue";
import CraftCanvas from "../../src/components/CraftCanvas.vue";
import CraftComponentSimpleText from "../../src/components/CraftComponentSimpleText.vue";
import CraftNodeStatic from "../../src/components/CraftNodeStatic.vue";
import CraftStaticRenderer from "../../src/components/CraftStaticRenderer.vue";
import { CraftNode } from "../../src/lib/craftNode";
import { CraftNodeResolverMap } from "../../src/lib/CraftNodeResolver";
import { defaultResolvers } from "../../src/resolvers/default";

const TestComponent = defineComponent({
  name: "TestComponent",
  props: {
    text: { type: String, default: "" },
  },
  setup(props, { slots }) {
    return () =>
      h("div", { class: "test-component" }, [props.text, slots.default?.()]);
  },
});

const TestContainer = defineComponent({
  name: "TestContainer",
  setup(_, { slots }) {
    return () => h("section", { class: "test-container" }, slots.default?.());
  },
});

const resolverMap: CraftNodeResolverMap<any> = {
  TestComponent: {
    componentName: "TestComponent", props: ["text"], component: TestComponent,
    defaultProps: { text: "default" },
  },
  TestContainer: {
    componentName: "TestContainer", props: [], component: TestContainer,
  },
  CraftComponentSimpleText: defaultResolvers.CraftComponentSimpleText,
  CraftCanvas: defaultResolvers.CraftCanvas,
};

const components = {
  TestComponent,
  TestContainer,
  CraftStaticRenderer,
  CraftNodeStatic,
  CraftComponentSimpleText,
  CraftCanvas,
};

describe("CraftStaticRenderer linked nodes saved by the editor", () => {
  const link = { page: "home", node: "footer" };
  // editor.nodeTree serializes a linked instance without componentName, props or slots.
  const savedTree = (): CraftNode[] => [
    {
      uuid: "root",
      componentName: "CraftCanvas",
      props: { componentName: "div" },
      slots: {
        default: [
          { uuid: "t", componentName: "TestComponent", props: { text: "before" }, slots: {} },
          { uuid: "l", parentUuid: "root", link, label: "Footer" } as CraftNode,
          { uuid: "u", componentName: "TestComponent", props: { text: "after" }, slots: {} },
        ],
      },
    },
  ];

  const createWrapper = (nodes: CraftNode[], resolveLink?: (l: { page: string; node: string }) => Promise<CraftNode | null>) =>
    mount(CraftStaticRenderer, {
      props: { nodes, resolverMap, resolveLink },
      global: { components },
    });

  it("renders the rest of the tree and resolves the linked content", async () => {
    const resolveLink = vi.fn(async () => ({
      uuid: "src",
      componentName: "TestComponent",
      props: { text: "linked content" },
      slots: {},
    }));
    const wrapper = createWrapper(savedTree(), resolveLink);
    await flushPromises();
    expect(resolveLink).toHaveBeenCalledWith(link);
    expect(wrapper.text()).toContain("before");
    expect(wrapper.text()).toContain("linked content");
    expect(wrapper.text()).toContain("after");
  });

  it("renders the rest of the tree without a resolveLink", () => {
    const wrapper = createWrapper(savedTree());
    expect(wrapper.text()).toContain("before");
    expect(wrapper.text()).toContain("after");
    // No wrapper div is left behind for the unresolved link node.
    expect(wrapper.find("[data-link-page]").exists()).toBe(false);
    expect(wrapper.find(".v-craft-linked-broken").exists()).toBe(false);
  });

  it("shows a broken-link placeholder when the resolver returns null", async () => {
    const wrapper = createWrapper(savedTree(), async () => null);
    await flushPromises();
    expect(wrapper.text()).toContain("Broken link: home / footer");
    expect(wrapper.text()).toContain("before");
    expect(wrapper.text()).toContain("after");
  });

  it("shows a broken-link placeholder when the resolver rejects", async () => {
    const wrapper = createWrapper(savedTree(), async () => Promise.reject(new Error("fetch failed")));
    await flushPromises();
    expect(wrapper.text()).toContain("Broken link: home / footer");
    expect(wrapper.text()).toContain("before");
    expect(wrapper.text()).toContain("after");
  });

  it("resolves a link inside the resolved subtree", async () => {
    const inner = { page: "home", node: "nav" };
    const resolveLink = vi.fn(async (l: { page: string; node: string }) =>
      l.node === "footer"
        ? {
            uuid: "src",
            componentName: "TestContainer",
            props: {},
            slots: {
              default: [{ uuid: "inner", link: inner, label: "Nav" } as CraftNode],
            },
          }
        : { uuid: "nav-src", componentName: "TestComponent", props: { text: "nested link" }, slots: {} },
    );
    const wrapper = createWrapper(savedTree(), resolveLink);
    await flushPromises();
    expect(wrapper.text()).toContain("nested link");
    expect(wrapper.text()).toContain("after");
  });

  it("stops a resolved subtree that links back to an ancestor's target", async () => {
    const resolveLink = vi.fn(async () => ({
      uuid: "src",
      componentName: "TestContainer",
      props: {},
      slots: {
        default: [{ uuid: "cycle", link, label: "Footer again" } as CraftNode],
      },
    }));
    const wrapper = createWrapper(savedTree(), resolveLink);
    await flushPromises();
    // The circular inner link resolves once, then renders as broken.
    expect(resolveLink).toHaveBeenCalledTimes(1);
    expect(wrapper.text()).toContain("Broken link: home / footer");
    expect(wrapper.text()).toContain("after");
  });
});
