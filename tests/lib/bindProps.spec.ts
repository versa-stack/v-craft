import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";
import { defineComponent, h } from "vue";
import { bindProps, renderable } from "../../src/lib/bindProps";
import CraftStaticRenderer from "../../src/components/CraftStaticRenderer.vue";
import CraftNodeResolver, { type CraftNodeResolverMap } from "../../src/lib/CraftNodeResolver";

describe("bindProps", () => {
  const entry = { componentName: "Card", props: ["title", "as"], elementProps: ["as"], defaultProps: { title: "host", note: "host" } };

  it("passes a component only the props its entry names", () => {
    expect(bindProps({}, { title: "a", other: "b" }, entry)).toEqual({ title: "a", note: "host" });
    expect(bindProps({}, { title: "a" }, { componentName: "Card" })).toEqual({});
  });

  it("checks a prop that names an element", () => {
    expect(bindProps({}, { as: "section" }, entry)).toHaveProperty("as", "section");
    expect(bindProps({}, { as: "a b" }, entry)).not.toHaveProperty("as");
  });

  it("passes an element only its attributes", () => {
    expect(bindProps("div", { title: "a", other: "b" })).toEqual({ title: "a" });
  });
});

describe("renderable", () => {
  it("keeps components and stands in for what is no name", () => {
    const Card = defineComponent({ render: () => h("p") });
    expect(renderable(Card)).toBe(Card);
    for (const value of [null, undefined, 1]) expect(renderable(value)).not.toBe(value);
  });
});

describe("components a stored name may reach", () => {
  const Card = defineComponent({ render: () => h("aside") });
  const node = { uuid: "1", componentName: "Card", props: {}, slots: {} };
  const render = (resolverMap: CraftNodeResolverMap) =>
    mount(CraftStaticRenderer, { props: { nodes: [node], resolverMap }, global: { components: { Card } } });

  it("takes a component from the resolver map", () => {
    expect(render({ Card: { componentName: "Card", component: Card } }).find("aside").exists()).toBe(true);
  });

  it("takes none from the app's registry", () => {
    for (const resolverMap of [{}, { Card: { componentName: "Card" } }]) {
      expect(render(resolverMap).find("aside").exists()).toBe(false);
    }
  });

  it("reads only the map's own entries", () => {
    const resolver = new CraftNodeResolver({});
    for (const name of Object.getOwnPropertyNames(Object.prototype)) expect(resolver.resolve(name)).toBeUndefined();
  });
});

