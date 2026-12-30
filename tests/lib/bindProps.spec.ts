import { flushPromises, mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";
import { defineAsyncComponent, defineComponent, h } from "vue";
import { bindableElement, bindableProps } from "@versa-stack/craft-core";
import { bindNodeProps, bindProps } from "../../src/lib/bindProps";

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

  it("never creates a script element", () => {
    expect(bindableElement("SCRIPT")).toBe("div");
    expect(bindableElement("p")).toBe("p");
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
    const Card = defineComponent({ props: { data: String }, setup: (p) => () => h("p", p.data) });
    const Lazy = defineAsyncComponent(() => Promise.resolve(Card));
    const wrapper = mount({ render: () => h(Lazy, bindNodeProps(Lazy, { data: "app:x" })) });
    await flushPromises();
    expect(wrapper.text()).toBe("app:x");
  });
});
