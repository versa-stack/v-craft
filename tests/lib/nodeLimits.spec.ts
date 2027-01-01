import { mount } from "@vue/test-utils";
import { describe, expect, it, vi } from "vitest";
import { defineComponent, h, ref, type Slots, type VNode } from "vue";
import CraftStaticRenderer from "../../src/components/CraftStaticRenderer.vue";
import type { CraftNode } from "../../src/lib/craftNode";
import { bindProps } from "../../src/lib/bindProps";
import { renderCraftNodesToVNodes } from "../../src/lib/renderCraftNodes";

const Failing = defineComponent(() => () => {
  throw new Error("failing component");
});
const Card = defineComponent({ render: () => h("aside") });
const resolverMap = {
  Failing: { componentName: "Failing", component: Failing },
  Card: { componentName: "Card", component: Card },
};
const nodes = ["Failing", "Card"].map((componentName) => ({ uuid: componentName, componentName, props: {}, slots: {} }));

describe("a failing node", () => {
  it.each([
    ["the static renderer", () => mount(CraftStaticRenderer, { props: { nodes, resolverMap } })],
    ["renderCraftNodesToVNodes", () => mount(defineComponent(() => () => h("div", renderCraftNodesToVNodes(nodes, { resolverMap }))))],
  ])("costs only itself in %s", (_, render) => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(render().html()).toContain("<aside>");
    error.mockRestore();
    warn.mockRestore();
  });
});

describe("the node budget", () => {
  const rows = Array.from({ length: 30_000 }, () => ({}));
  const list = { uuid: "list", componentName: "div", props: {}, slots: { default: [{ uuid: "row", componentName: "span", props: {}, slots: {} }] } };
  const nodeDataMap = { list: { type: "list" as const, list: rows } };
  const map = { div: { componentName: "div" }, span: { componentName: "span" } };

  it.each([
    ["the static renderer", () => mount(CraftStaticRenderer, { props: { nodes: [list], resolverMap: map, nodeDataMap } })],
    ["renderCraftNodesToVNodes", () => mount({ render: () => h("div", renderCraftNodesToVNodes([list], { resolverMap: map, nodeDataMap })) })],
  ])("limits the rows of a page in %s, anew for each render", (_, render) => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    for (const wrapper of [render(), render()]) {
      expect(wrapper.element.querySelectorAll("span")).toHaveLength(19_999);
      wrapper.unmount();
    }
    error.mockRestore();
  }, 60_000);
});

describe("a slot closed and reopened by its component", () => {
  const Toggle = defineComponent((_, { slots }) => {
    const open = ref(true);
    return () => h("section", [h("button", { onClick: () => (open.value = !open.value) }), open.value ? slots.default?.() : null]);
  });
  const child = (uuid: string, componentName: string, children: CraftNode[] = []): CraftNode => ({ uuid, componentName, props: {}, slots: { default: children } });
  const spans = Array.from({ length: 200 }, (_, i) => child(`s${i}`, "span"));
  const map = { Toggle: { componentName: "Toggle", component: Toggle }, div: { componentName: "div" }, span: { componentName: "span" } };

  it.each([
    ["stored nodes", [child("t", "Toggle", spans)], undefined],
    ["list rows", [child("t", "Toggle", [child("list", "div", [child("row", "span")])])], { list: { type: "list" as const, list: Array.from({ length: 200 }, () => ({})) } }],
  ])("keeps %s, however often", async (_, nodes, nodeDataMap) => {
    const wrapper = mount(CraftStaticRenderer, { props: { nodes, resolverMap: map, nodeDataMap } });
    for (let i = 0; i < 220; i++) await wrapper.find("button").trigger("click");
    expect(wrapper.findAll("span")).toHaveLength(200);
  }, 60_000);
});

describe("an event name", () => {
  const dispatch = vi.fn();
  const node = { uuid: "1", componentName: "Card", props: {}, slots: {}, interactions: [{ on: "onClick" }, { on: "onPicked" }, { on: "onVnodeMounted" }] };
  const handlers = (events?: string[]) => {
    const [vnode] = renderCraftNodesToVNodes([node], { resolverMap: { Card: { componentName: "Card", component: Card, events } }, eventsContext: { dispatch } });
    return Object.keys(((vnode.children as Slots).default!() as unknown as VNode).props!).filter((name) => name.startsWith("on"));
  };

  it("is a DOM event or one the entry lists", () => {
    expect(handlers()).toEqual(["onClick"]);
    expect(handlers(["picked", "vnodeMounted"])).toEqual(["onClick", "onPicked"]);
  });
});

describe("a value an element cannot hold", () => {
  it.each([
    ["input", { type: "file", value: "x" }],
    ["meter", { value: "x" }],
    ["progress", { value: "x" }],
  ])("is left off %s", (element, props) => {
    expect(bindProps(element, props)).not.toHaveProperty("value");
  });

  it("stays where it is a number", () => {
    expect(bindProps("meter", { value: "0.5" })).toEqual({ value: "0.5" });
  });
});
