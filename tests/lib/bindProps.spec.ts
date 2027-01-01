import { flushPromises, mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";
import { defineAsyncComponent, defineComponent, h } from "vue";
import { bindableElement, bindableProps } from "@versa-stack/craft-core";
import { bindNodeProps, bindProps, renderable } from "../../src/lib/bindProps";
import CraftStaticRenderer from "../../src/components/CraftStaticRenderer.vue";
import CraftNodeResolver, { type CraftNodeResolverMap } from "../../src/lib/CraftNodeResolver";

describe("bindableProps", () => {
  it.each([
    ["innerHTML", "x"], ["InnerHtml", "x"], ["outerHTML", "x"], ["textContent", "x"], ["srcDoc", "x"],
    ["protocol", "x:"], ["onclick", "x"], ["onClickOnce", "x"], ["ONLOAD", ["x"]], [".id", "x"], ["^id", "x"],
    ["href", "javascript:x"], ["src", "data:x"], ["action", " vbscript:x"], ["formAction", "java\tscript:x"],
    ["xlink:href", "\u0000javascript:x"], ["poster", "blob:x"], ["data", ["javascript:x"]], ["to", "javascript:x"],
    ["values", "#a; javascript:x"],
  ])("refuses %s %j", (name, value) => {
    expect(bindableProps({ [name]: value })).toEqual({});
  });

  it.each([
    ["href", "http://a"], ["href", "https://a"], ["href", "mailto:a@b"], ["href", "tel:1"], ["src", "/a:b"],
    ["href", "?q=a:b"], ["href", "#a"], ["href", "//a"], ["href", undefined], ["title", "javascript:x"],
    ["onClick", () => {}], ["data-x", "x"], ["width", 1],
  ])("keeps %s %j", (name, value) => {
    expect(bindableProps({ [name]: value })).toEqual({ [name]: value });
  });

  const images = ["png", "jpeg", "gif", "webp", "avif", "svg+xml"].map((type) => `data:image/${type};base64,AA`);

  it.each([...images, "data:image/svg+xml,%3Csvg/%3E", "blob:https://a/b"])("paints %s", (url) => {
    for (const [element, name] of [["img", "src"], ["IMG", "src"], ["video", "poster"]]) {
      expect(bindableProps({ [name]: url }, undefined, element)).toEqual({ [name]: url });
    }
    for (const [element, name] of [
      ["iframe", "src"], ["object", "data"], ["embed", "src"], ["a", "href"], ["form", "action"],
      ["a", "xlink:href"], ["video", "src"], ["source", "src"], ["image", "href"], ["", "src"],
    ]) {
      expect(bindableProps({ [name]: url }, undefined, element)).toEqual({});
    }
  });

  it("paints no other data URL", () => {
    expect(bindableProps({ src: "data:text/html,x" }, undefined, "img")).toEqual({});
    expect(bindableProps({ src: "data:image/pngx,x" }, undefined, "img")).toEqual({});
  });

  it("keeps lists and objects a component reads from its attributes", () => {
    const attrs = { data: [{ a: 1 }], to: { name: "home" }, values: [1, 2] };
    expect(bindableProps(attrs)).toEqual(attrs);
    expect(bindableProps({ data: { toString: "x" } })).toEqual({});
  });

  it("drops a __proto__ key from stored JSON", () => {
    const bound = bindableProps(JSON.parse('{"__proto__":{"onclick":"x"}}'));
    expect(Object.keys(bound)).toEqual([]);
    expect(Object.getPrototypeOf(bound)).toBe(Object.prototype);
  });

  it.each(["p", "H1", "my-element", "svg", "foreignObject"])("creates a %s element", (name) => {
    expect(bindableElement(name)).toBe(name);
  });

  it.each(["SCRIPT", "base", "meta", "link", "Style", "x:script", "svg:script", "a:SCRIPT", "a b", "1a", "", null, undefined, 1, {}])(
    "creates no element for %j",
    (name) => {
      expect(bindableElement(name)).toBeNull();
    },
  );

  it("leaves out what replaces an element's content", () => {
    expect(bindableProps({ innerText: "x", text: "x" }, undefined, "a")).toEqual({});
    expect(bindableProps({ text: "x" })).toEqual({ text: "x" });
  });
});

describe("bindProps", () => {
  const stored = { data: "app:x", onLabel: "On", "inner-html": "x" };

  it("passes what a component, its mixins and its base declare", () => {
    const component = { extends: { props: ["data"] }, mixins: [{ props: { onLabel: String } }], props: ["innerHtml"] };
    expect(bindProps(component, stored)).toEqual(stored);
    expect(bindProps({ props: [] }, stored)).toEqual({ "inner-html": "x" });
  });

  it("renders again with the declared props once a lazy component has loaded", async () => {
    const Card = defineComponent({ props: { data: { type: String, default: "" } }, setup: (p) => () => h("p", p.data) });
    const Lazy = defineAsyncComponent(() => Promise.resolve(Card));
    const wrapper = mount({ render: () => h(Lazy, bindNodeProps(Lazy, { data: "app:x" })) });
    await flushPromises();
    expect(wrapper.text()).toBe("app:x");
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

