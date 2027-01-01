import { FormKitSchemaDefinition } from "@formkit/core";
import type { CraftNodeEventsDispatch } from "../../src/components/composable/useCraftNodeEvents";
import { flushPromises, mount } from "@vue/test-utils";
import { freshStores } from "../helpers";
import { v4 as uuidv4 } from "uuid";
import { beforeEach, describe, expect, it } from "vitest";
import { defineComponent, h, nextTick, ref, type Component, type SetupContext } from "vue";
import CraftCanvas from "../../src/components/CraftCanvas.vue";
import CraftComponentSimpleText from "../../src/components/CraftComponentSimpleText.vue";
import CraftNodeViewer from "../../src/components/CraftNodeViewer.vue";
import { CraftNode } from "../../src/lib/craftNode";
import CraftNodeResolver, {
  CraftNodeResolverMap,
} from "../../src/lib/CraftNodeResolver";
import { defaultResolvers } from "../../src/resolvers/default";

const createSimpleText = (
  content: string = "Hello World",
  componentName: string = "h1",
) => {
  return {
    componentName: "CraftComponentSimpleText",
    props: {
      content,
      componentName,
    },
    slots: {},
    uuid: uuidv4(),
  };
};

const createCanvas = <
  _T extends FormKitSchemaDefinition = FormKitSchemaDefinition,
>(
  children: CraftNode[],
) => {
  return {
    componentName: "CraftCanvas",
    props: {
      componentName: "div",
    },
    slots: {
      default: children,
    },
    uuid: uuidv4(),
  };
};

const AsyncLeaf = defineComponent({
  name: "AsyncLeaf",
  template: `<div class="async-leaf">async leaf</div>`,
});

const asyncLeafFactory = () => Promise.resolve(AsyncLeaf);

const SidedLayout: Component = {
  name: "SidedLayout",
  setup(_: unknown, { slots }: SetupContext) {
    return () =>
      h("div", { class: "sided" }, [
        slots.left ? h("aside", { class: "left" }, slots.left()) : null,
        slots.default ? h("main", slots.default()) : h("p", { class: "no-default" }),
        slots.right ? h("aside", { class: "right" }, slots.right()) : null,
      ]);
  },
};

let stores: ReturnType<typeof freshStores>;

const mountSided = (slots: Record<string, CraftNode[]>) =>
  mount(CraftNodeViewer, {
    props: { craftNode: { componentName: "SidedLayout", props: {}, slots, uuid: uuidv4() } as CraftNode },
    global: {
      components: { CraftNodeViewer, CraftComponentSimpleText, SidedLayout },
      provide: { ...stores.provide,
        resolver: ref(
          new CraftNodeResolver({
            CraftComponentSimpleText: defaultResolvers.CraftComponentSimpleText,
            SidedLayout: { componentName: "SidedLayout", props: [], component: SidedLayout, slots: ["left", "default", "right"] },
          } as CraftNodeResolverMap<unknown>),
        ),
      },
    },
  });

describe("CraftNodeViewer", () => {
  beforeEach(() => {
    stores = freshStores();
  });

  it("gives each row of a list datasource its data", () => {
    const text = {
      ...createSimpleText("", "span"),
      slotsPropsPropsMap: { data: { content: "$.title" } },
    } as CraftNode;
    const list = createCanvas([text]) as CraftNode;

    const wrapper = mount(CraftNodeViewer, {
      props: {
        craftNode: list,
        nodeDataMap: { [list.uuid]: { type: "list", list: [{ title: "One" }, { title: "Two" }] } },
      },
      global: {
        components: { CraftNodeViewer, CraftCanvas, CraftComponentSimpleText },
        provide: {
          ...stores.provide,
          resolver: ref(new CraftNodeResolver(defaultResolvers as CraftNodeResolverMap<unknown>)),
        },
      },
    });

    expect(wrapper.findAll("span").map((s) => s.text())).toEqual(["One", "Two"]);
  });

  it("does not pass a named slot that has no children", () => {
    const wrapper = mountSided({ left: [createSimpleText("facets")], default: [createSimpleText("grid")], right: [] });
    expect(wrapper.find("aside.left").exists()).toBe(true);
    expect(wrapper.find("aside.right").exists()).toBe(false);
    expect(wrapper.find("main").text()).toContain("grid");
  });

  it("still passes an empty default slot", () => {
    const wrapper = mountSided({ left: [createSimpleText("facets")], default: [], right: [] });
    expect(wrapper.find("main").exists()).toBe(true);
    expect(wrapper.find(".no-default").exists()).toBe(false);
  });

  it("renders the correct component based on the craftNode", async () => {
    const craftNode = ref(createSimpleText());

    const resolver = ref(
      new CraftNodeResolver({
        CraftComponentSimpleText: defaultResolvers.CraftComponentSimpleText,
      } as CraftNodeResolverMap<any>),
    );

    const wrapper = mount(CraftNodeViewer, {
      props: {
        craftNode: craftNode.value,
      },
      global: {
        components: {
          CraftNodeViewer,
          CraftComponentSimpleText,
        },
        provide: { ...stores.provide,
          resolver,
        },
      },
    });

    expect(
      wrapper.findComponent({ name: "CraftComponentSimpleText" }).exists(),
    ).toBe(true);
    expect(
      wrapper
        .findComponent({
          name: "CraftComponentSimpleText",
        })
        .element.tagName.toLowerCase(),
    ).toBe("h1");
    expect(wrapper.text()).toContain("Hello World");

    craftNode.value.props.componentName = "p";
    await nextTick();

    expect(
      wrapper
        .findComponent({
          name: "CraftComponentSimpleText",
        })
        .element.tagName.toLowerCase(),
    ).toBe("p");
  });

  it("renders the correct component tree based on craftNode", async () => {
    const craftNode = ref(createCanvas([createSimpleText()]));
    const editor = stores.editor;
    editor.enable();

    const resolver = ref(
      new CraftNodeResolver({
        CraftComponentSimpleText: defaultResolvers.CraftComponentSimpleText,
        CraftCanvas: defaultResolvers.CraftCanvas,
        div: {
          componentName: "div",
        },
      } as CraftNodeResolverMap<any>),
    );

    const wrapper = mount(CraftNodeViewer, {
      props: {
        craftNode: craftNode.value,
      },
      global: {
        components: {
          CraftNodeViewer,
          CraftComponentSimpleText,
          CraftCanvas,
        },
        provide: { ...stores.provide,
          resolver,
        },
      },
    });

    expect(wrapper.findComponent({ name: "CraftCanvas" }).exists()).toBe(true);

    expect(
      wrapper.findComponent({ name: "CraftComponentSimpleText" }).exists(),
    ).toBe(true);

    expect(
      wrapper
        .findComponent({
          name: "CraftComponentSimpleText",
        })
        .element.tagName.toLowerCase(),
    ).toBe("h1");
    expect(wrapper.text()).toContain("Hello World");

    craftNode.value.slots.default[0].props.componentName = "p";
    await nextTick();

    expect(
      wrapper
        .findComponent({
          name: "CraftComponentSimpleText",
        })
        .element.tagName.toLowerCase(),
    ).toBe("p");
  });

  it("does not render slot templates for non-canvas nodes with empty slots", () => {
    const craftNode = ref({
      componentName: "div",
      props: {},
      slots: { default: [] },
      uuid: uuidv4(),
    });

    const resolver = ref(
      new CraftNodeResolver({
        div: { componentName: "div" },
      } as CraftNodeResolverMap<any>),
    );

    const wrapper = mount(CraftNodeViewer, {
      props: {
        craftNode: craftNode.value,
      },
      global: {
        components: {
          CraftNodeViewer,
        },
        provide: { ...stores.provide,
          resolver,
        },
      },
    });

    expect(wrapper.find("div").exists()).toBe(true);
    expect(wrapper.findAllComponents({ name: "CraftNodeViewer" })).toHaveLength(
      0,
    );
  });

  it("renders slot templates for canvas nodes with empty slots", () => {
    const craftNode = ref(createCanvas([]));

    const resolver = ref(
      new CraftNodeResolver({
        CraftCanvas: defaultResolvers.CraftCanvas,
        div: { componentName: "div" },
      } as CraftNodeResolverMap<any>),
    );

    const wrapper = mount(CraftNodeViewer, {
      props: {
        craftNode: craftNode.value,
      },
      global: {
        components: {
          CraftNodeViewer,
          CraftCanvas,
        },
        provide: { ...stores.provide,
          resolver,
        },
      },
    });

    expect(wrapper.findComponent({ name: "CraftCanvas" }).exists()).toBe(true);
  });

  it("renders slot templates for non-canvas nodes with non-empty slots", () => {
    const craftNode = ref({
      componentName: "div",
      props: {},
      slots: { default: [createSimpleText()] },
      uuid: uuidv4(),
    });

    const resolver = ref(
      new CraftNodeResolver({
        div: { componentName: "div" },
        CraftComponentSimpleText: defaultResolvers.CraftComponentSimpleText,
      } as CraftNodeResolverMap<any>),
    );

    const wrapper = mount(CraftNodeViewer, {
      props: {
        craftNode: craftNode.value,
      },
      global: {
        components: {
          CraftNodeViewer,
          CraftComponentSimpleText,
        },
        provide: { ...stores.provide,
          resolver,
        },
      },
    });

    expect(wrapper.find("div").exists()).toBe(true);
    expect(
      wrapper.findComponent({ name: "CraftComponentSimpleText" }).exists(),
    ).toBe(true);
  });

  it("does not render slot templates for void HTML elements with empty slots", () => {
    const craftNode = ref({
      componentName: "img",
      props: { src: "https://example.com/image.jpg", class: "w-full" },
      slots: { default: [] },
      uuid: uuidv4(),
    });

    const resolver = ref(
      new CraftNodeResolver({
        img: { componentName: "img" },
      } as CraftNodeResolverMap<any>),
    );

    const wrapper = mount(CraftNodeViewer, {
      props: {
        craftNode: craftNode.value,
      },
      global: {
        components: {
          CraftNodeViewer,
        },
        provide: { ...stores.provide,
          resolver,
        },
      },
    });

    expect(wrapper.find("img").exists()).toBe(true);
    expect(wrapper.findAllComponents({ name: "CraftNodeViewer" })).toHaveLength(
      0,
    );
  });

  it("renders a leaf node from an async component factory", async () => {
    const craftNode = ref({
      componentName: "AsyncLeaf",
      props: {},
      slots: {},
      uuid: uuidv4(),
    });

    const resolver = ref(
      new CraftNodeResolver({
        AsyncLeaf: { componentName: "AsyncLeaf", component: asyncLeafFactory },
      } as CraftNodeResolverMap<any>),
    );

    const wrapper = mount(CraftNodeViewer, {
      props: { craftNode: craftNode.value },
      global: {
        components: { CraftNodeViewer },
        provide: { ...stores.provide, resolver },
      },
    });

    await flushPromises();

    expect(wrapper.find(".async-leaf").exists()).toBe(true);
    expect(wrapper.text()).toBe("async leaf");
  });

  it("renders child nodes of an async leaf node", async () => {
    const AsyncParent = defineComponent({
      name: "AsyncParent",
      template: `<div class="async-parent"><slot /></div>`,
    });

    const craftNode = ref({
      componentName: "AsyncParent",
      props: {},
      slots: {
        default: [
          {
            componentName: "AsyncLeaf",
            props: {},
            slots: {},
            uuid: uuidv4(),
          },
        ],
      },
      uuid: uuidv4(),
    });

    const resolver = ref(
      new CraftNodeResolver({
        AsyncParent: {
          componentName: "AsyncParent",
          component: () => Promise.resolve(AsyncParent),
        },
        AsyncLeaf: { componentName: "AsyncLeaf", component: asyncLeafFactory },
      } as CraftNodeResolverMap<any>),
    );

    const wrapper = mount(CraftNodeViewer, {
      props: { craftNode: craftNode.value },
      global: {
        components: { CraftNodeViewer },
        provide: { ...stores.provide, resolver },
      },
    });

    await flushPromises();

    expect(wrapper.find(".async-parent").exists()).toBe(true);
    expect(wrapper.find(".async-leaf").exists()).toBe(true);
  });

  describe("runtime event ctx via the editor store (nodeValues, setNodeProps, state, getNode)", () => {
    const mountNode = (
      craftNode: CraftNode,
      resolverMap: CraftNodeResolverMap<any>,
    ) =>
      mount(CraftNodeViewer, {
        props: { craftNode },
        global: {
          components: { CraftNodeViewer, CraftComponentSimpleText },
          provide: { ...stores.provide, resolver: ref(new CraftNodeResolver(resolverMap)) },
        },
      });

    it("captures a native input's typed value and exposes it to another node's click handler via ctx.nodeValues, resolving the target through ctx.getNode", async () => {
      const editor = stores.editor;

      const inputNode = { uuid: uuidv4(), componentName: "input", props: {}, slots: {} };
      const outputNode = createSimpleText("before", "span");
      const triggerNode = {
        ...createSimpleText("trigger", "button"),
        interactions: [{ on: "click" }],
      };
      editor.setEventsContext({
        dispatch: ((_n, _e, _a, _d, rt) => {
          if (rt.getNode?.(outputNode.uuid) && Object.keys(rt.getNodes?.() || {}).length > 0)
            rt.setNodeProps?.(outputNode.uuid, { content: rt.nodeValues?.[inputNode.uuid]?.value ?? "" });
        }) as CraftNodeEventsDispatch,
      });

      editor.setNodes([inputNode, outputNode, triggerNode]);

      const resolverMap: CraftNodeResolverMap<any> = {
        ...defaultResolvers,
        input: { componentName: "input" },
      };

      const inputWrapper = mountNode(
        editor.nodeMap.get(inputNode.uuid)!,
        resolverMap,
      );
      const outputWrapper = mountNode(
        editor.nodeMap.get(outputNode.uuid)!,
        resolverMap,
      );
      const triggerWrapper = mountNode(
        editor.nodeMap.get(triggerNode.uuid)!,
        resolverMap,
      );

      await inputWrapper.find("input").setValue("typed value");
      await triggerWrapper.trigger("click");
      await nextTick();

      expect(outputWrapper.text()).toBe("typed value");
    });

    it("shares ctx.state across separately mounted nodes", async () => {
      const editor = stores.editor;

      const counterNode = createSimpleText("0", "span");
      const makeIncrementNode = () => ({
        ...createSimpleText("click", "button"),
        interactions: [{ on: "click" }],
      });
      editor.setEventsContext({
        dispatch: ((_n, _e, _a, _d, rt) => {
          rt.state!.count = (rt.state!.count || 0) + 1;
          rt.setNodeProps?.(counterNode.uuid, { content: String(rt.state!.count) });
        }) as CraftNodeEventsDispatch,
      });
      const firstNode = makeIncrementNode();
      const secondNode = makeIncrementNode();

      editor.setNodes([counterNode, firstNode, secondNode]);

      const resolverMap: CraftNodeResolverMap<any> = { ...defaultResolvers };
      const counterWrapper = mountNode(
        editor.nodeMap.get(counterNode.uuid)!,
        resolverMap,
      );
      const firstWrapper = mountNode(
        editor.nodeMap.get(firstNode.uuid)!,
        resolverMap,
      );
      const secondWrapper = mountNode(
        editor.nodeMap.get(secondNode.uuid)!,
        resolverMap,
      );

      await firstWrapper.trigger("click");
      await secondWrapper.trigger("click");
      await nextTick();

      expect(counterWrapper.text()).toBe("2");
    });
  });
});
