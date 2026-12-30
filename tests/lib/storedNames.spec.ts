import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";
import { defineComponent, h } from "vue";
import { storedName } from "@versa-stack/craft-core";
import CraftCanvas from "../../src/components/CraftCanvas.vue";
import CraftComponentSimpleText from "../../src/components/CraftComponentSimpleText.vue";
import CraftStaticRenderer from "../../src/components/CraftStaticRenderer.vue";
import type { CraftNode } from "../../src/lib/craftNode";
import CraftNodeResolver, { type CraftNodeResolverMap } from "../../src/lib/CraftNodeResolver";
import { renderCraftNodesToVNodes } from "../../src/lib/renderCraftNodes";
import { defaultResolvers } from "../../src/resolvers/default";

const Card = defineComponent({ render: () => h("aside") });
const resolverMap = { ...defaultResolvers, Card: { componentName: "Card", component: Card } } as unknown as CraftNodeResolverMap;
const values = [
  ["object", { render: () => h("aside") }],
  ["array", ["Card"]],
  ["number", 1],
  ["boolean", true],
  ["null", null],
] as const;

const node = (componentName: unknown, props = {}, children: CraftNode[] = []) =>
  ({ uuid: `${Math.random()}`, componentName, props, slots: { default: children } }) as CraftNode;
const child = node("CraftCanvas", { componentName: "em" });

describe.each(values)("a stored name that is a %s", (_, value) => {
  it("is no name", () => {
    expect(storedName(value)).toBe("");
    expect(new CraftNodeResolver(resolverMap).resolve(value as unknown as string)).toBeUndefined();
  });

  it("keeps the children in the static renderer", () => {
    const wrapper = mount(CraftStaticRenderer, {
      props: { nodes: [node("CraftCanvas", { componentName: value }, [child])], resolverMap },
      global: { components: { CraftCanvas, CraftComponentSimpleText } },
    });
    expect(wrapper.find("em").exists()).toBe(true);
    expect(wrapper.find("aside").exists()).toBe(false);
  });

  it("creates no element for a plain text, its words stay", () => {
    const wrapper = mount(CraftStaticRenderer, {
      props: { nodes: [node("CraftComponentSimpleText", { componentName: value, content: "x" })], resolverMap },
      global: { components: { CraftCanvas, CraftComponentSimpleText } },
    });
    expect(wrapper.text()).toBe("x");
    expect(wrapper.element.querySelector("*")).toBeNull();
  });

  it("keeps the children in renderCraftNodesToVNodes", () => {
    const wrapper = mount({
      render: () =>
        h("div", renderCraftNodesToVNodes([node(value, {}, [node("em")])], { resolverMap, componentRegistry: { Card } })),
    });
    expect(wrapper.find("em").exists()).toBe(true);
    expect(wrapper.find("aside").exists()).toBe(false);
  });
});
