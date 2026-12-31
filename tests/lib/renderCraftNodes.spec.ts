import { describe, expect, it, vi } from "vitest";
import { h, defineComponent } from "vue";
import { renderCraftNodesToVNodes, renderCraftNodeToVNode } from "../../src/lib/renderCraftNodes";
import { CraftNode } from "../../src/lib/craftNode";
import CraftComponentSimpleText from "../../src/components/CraftComponentSimpleText.vue";
import { CraftNodeResolverMap } from "../../src/lib/CraftNodeResolver";
import CraftNodeResolver from "../../src/lib/CraftNodeResolver";

const TestComponent = defineComponent({
  name: "TestComponent",
  props: {
    text: { type: String, default: "" },
  },
  setup(props, { slots }) {
    return () => h("div", { class: "test-component" }, [props.text, slots.default?.()]);
  },
});

describe("renderCraftNodes", () => {
  const resolverMap: CraftNodeResolverMap<any> = {
    TestComponent: {
      componentName: "TestComponent",
      defaultProps: { text: "default" },
    },
  };

  describe("renderCraftNodeToVNode", () => {
    it("creates a VNode from a CraftNode", () => {
      const node: CraftNode = {
        uuid: "1",
        componentName: "TestComponent",
        props: { text: "Hello" },
        slots: {},
      };

      const resolver = new CraftNodeResolver(resolverMap);
      const vnode = renderCraftNodeToVNode(node, resolver, { TestComponent });

      expect(vnode).not.toBeNull();
      expect(vnode!.type).toBe(TestComponent);
      expect(vnode!.props?.text).toBe("Hello");
      expect(vnode!.key).toBe("1");
    });

    it("merges default props with node props", () => {
      const node: CraftNode = {
        uuid: "1",
        componentName: "TestComponent",
        props: {},
        slots: {},
      };

      const resolver = new CraftNodeResolver(resolverMap);
      const vnode = renderCraftNodeToVNode(node, resolver, { TestComponent });

      expect(vnode).not.toBeNull();
      expect(vnode!.props?.text).toBe("default");
    });

    it("resolves a shipped component name without a componentRegistry", () => {
      const node: CraftNode = {
        uuid: "1",
        componentName: "CraftComponentSimpleText",
        props: { componentName: "p", content: "Hi" },
        slots: {},
      };

      const resolver = new CraftNodeResolver({
        CraftComponentSimpleText: {
          componentName: "CraftComponentSimpleText",
        },
      });
      const vnode = renderCraftNodeToVNode(node, resolver);

      expect(vnode).not.toBeNull();
      expect(vnode!.type).toBe(CraftComponentSimpleText);
    });

    it("node props override default props", () => {
      const node: CraftNode = {
        uuid: "1",
        componentName: "TestComponent",
        props: { text: "override" },
        slots: {},
      };

      const resolver = new CraftNodeResolver(resolverMap);
      const vnode = renderCraftNodeToVNode(node, resolver, { TestComponent });

      expect(vnode).not.toBeNull();
      expect(vnode!.props?.text).toBe("override");
    });

    it("renders children recursively", () => {
      const node: CraftNode = {
        uuid: "1",
        componentName: "TestComponent",
        props: {},
        slots: {
          default: [
            {
              uuid: "2",
              componentName: "TestComponent",
              props: { text: "child" },
              slots: {},
            },
          ],
        },
      };

      const resolver = new CraftNodeResolver(resolverMap);
      const vnode = renderCraftNodeToVNode(node, resolver, { TestComponent });

      expect(vnode).not.toBeNull();
      expect(vnode!.children).toHaveLength(1);
      expect((vnode!.children as any[])[0].props?.text).toBe("child");
    });

    it("returns null for hidden nodes", () => {
      const node: CraftNode = {
        uuid: "1",
        componentName: "TestComponent",
        props: {},
        slots: {},
        visible: false,
      };

      const resolver = new CraftNodeResolver(resolverMap);
      const vnode = renderCraftNodeToVNode(node, resolver, { TestComponent });

      expect(vnode).toBeNull();
    });
  });

  describe("renderCraftNodesToVNodes", () => {
    it("renders multiple nodes", () => {
      const nodes: CraftNode[] = [
        {
          uuid: "1",
          componentName: "TestComponent",
          props: { text: "First" },
          slots: {},
        },
        {
          uuid: "2",
          componentName: "TestComponent",
          props: { text: "Second" },
          slots: {},
        },
      ];

      const vnodes = renderCraftNodesToVNodes(nodes, {
        resolverMap,
        componentRegistry: { TestComponent },
      });

      expect(vnodes).toHaveLength(2);
      expect(vnodes[0].props?.text).toBe("First");
      expect(vnodes[1].props?.text).toBe("Second");
    });

    it("returns empty array for empty nodes", () => {
      const vnodes = renderCraftNodesToVNodes([], { resolverMap });
      expect(vnodes).toHaveLength(0);
    });

    it("filters out hidden nodes", () => {
      const nodes: CraftNode[] = [
        {
          uuid: "1",
          componentName: "TestComponent",
          props: { text: "First" },
          slots: {},
        },
        {
          uuid: "2",
          componentName: "TestComponent",
          props: { text: "Second" },
          slots: {},
          visible: false,
        },
      ];

      const vnodes = renderCraftNodesToVNodes(nodes, {
        resolverMap,
        componentRegistry: { TestComponent },
      });

      expect(vnodes).toHaveLength(1);
      expect(vnodes[0].props?.text).toBe("First");
    });

    it("handles data binding with single type", () => {
      const node: CraftNode = {
        uuid: "1",
        componentName: "TestComponent",
        props: {},
        slots: {
          default: [
            {
              uuid: "2",
              componentName: "TestComponent",
              props: { text: "child" },
              slots: {},
            },
          ],
        },
      };

      const nodeDataMap = {
        "1": {
          type: "single" as const,
          item: { text: "data-value" },
          slotName: "default",
        },
      };

      const resolver = new CraftNodeResolver(resolverMap);
      const vnode = renderCraftNodeToVNode(node, resolver, { TestComponent }, nodeDataMap);

      expect(vnode).not.toBeNull();
      expect(vnode!.children).toHaveLength(1);
      expect((vnode!.children as any[])[0].props?.text).toBe("data-value");
    });

    it("handles data binding with list type", () => {
      const node: CraftNode = {
        uuid: "1",
        componentName: "TestComponent",
        props: {},
        slots: {
          default: [
            {
              uuid: "2",
              componentName: "TestComponent",
              props: { text: "child" },
              slots: {},
            },
          ],
        },
      };

      const nodeDataMap = {
        "1": {
          type: "list" as const,
          list: [{ text: "item1" }, { text: "item2" }],
          slotName: "default",
        },
      };

      const resolver = new CraftNodeResolver(resolverMap);
      const vnode = renderCraftNodeToVNode(node, resolver, { TestComponent }, nodeDataMap);

      expect(vnode).not.toBeNull();
      expect(vnode!.children).toHaveLength(2);
    });

    it("handles event handlers", () => {
      const node: CraftNode = {
        uuid: "1",
        componentName: "TestComponent",
        props: {},
        slots: {},
        interactions: [{ on: "onClick" }],
      };

      const dispatch = vi.fn();
      const eventsContext = { dispatch };
      const resolver = new CraftNodeResolver(resolverMap);
      const vnode = renderCraftNodeToVNode(node, resolver, { TestComponent }, undefined, eventsContext);

      expect(vnode).not.toBeNull();
      (vnode!.props as any).onClick("arg");
      expect(dispatch).toHaveBeenCalledWith(node, "onClick", ["arg"], undefined, {});
    });

    it.each(["title", "click"])("binds no handler under a name that is no event prop: %s", (on) => {
      const node: CraftNode = {
        uuid: "1",
        componentName: "button",
        props: {},
        slots: {},
        interactions: [{ on }],
      };

      const dispatch = vi.fn();
      const resolver = new CraftNodeResolver(resolverMap);
      const vnode = renderCraftNodeToVNode(node, resolver, undefined, undefined, { dispatch });

      expect(vnode).not.toBeNull();
      expect(vnode!.props?.[on]).toBeUndefined();
    });

    it("handles multiple named slots", () => {
      const node: CraftNode = {
        uuid: "1",
        componentName: "TestComponent",
        props: {},
        slots: {
          header: [
            {
              uuid: "2",
              componentName: "TestComponent",
              props: { text: "header" },
              slots: {},
            },
          ],
          body: [
            {
              uuid: "3",
              componentName: "TestComponent",
              props: { text: "body" },
              slots: {},
            },
          ],
        },
      };

      const resolver = new CraftNodeResolver(resolverMap);
      const vnode = renderCraftNodeToVNode(node, resolver, { TestComponent });

      expect(vnode).not.toBeNull();
      expect(vnode!.children).toHaveLength(2);
    });
  });
});
