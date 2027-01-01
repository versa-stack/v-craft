import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";
import { bindableElement, bindableProps, componentProps, plainData, storedName } from "../src/bindableProps";
import { CraftNodeResolver } from "../src/CraftNodeResolver";

type Row = { framework: string; element: string; props: Record<string, unknown> };

const file = join(dirname(fileURLToPath(import.meta.url)), "..", "fixtures", "refused-props.json");
const rows: Row[] = JSON.parse(readFileSync(file, "utf-8"));

describe("stored props are bound by one rule in every framework", () => {
  it.each(rows)("binds nothing from table row %#", (row) => {
    expect(bindableProps(row.props, row.element, [])).toEqual({});
  });

  it.each(["href", "xlink:href", "xlinkHref", "formAction", "srcSet"])(
    "keeps a web address in %s",
    (name) => {
      const props = { [name]: "https://example.com/a" };
      expect(bindableProps(props, "a", [])).toEqual(props);
    },
  );

  it("keeps ordinary props", () => {
    const listener = () => undefined;
    const props = {
      id: "a",
      class: "a b",
      style: { color: "red", "--gap": "1px" },
      "data-x": "1",
      "aria-label": "a",
      "xml:lang": "de",
      onClick: listener,
      "onUpdate:modelValue": listener,
    };
    expect(bindableProps(props, "div", [])).toEqual(props);
    expect(bindableProps({ srcset: "data:image/png;base64,AA 1x" }, "img", [])).toHaveProperty("srcset");
  });

  it.each([
    ["title", ["a"]],
    ["title", { toString: "x" }],
    ["style", { color: ["a"] }],
    ["style", { length: "1" }],
    ["style", { "0": "a" }],
    ["style", [{ color: "red" }]],
    ["class", ['a"']],
    ["class", [["a"]]],
    ["class", { a: {} }],
    ["classList", { a: true }],
    ["content", () => undefined],
    ["", "a"],
    ["a\u0000", "a"],
    ["setAttribute", "a"],
    ["addEventListener", "a"],
    ["hasOwnProperty", "a"],
  ])("binds no other value or name (%#)", (name, value) => {
    expect(bindableProps({ [name]: value }, "div", [])).toEqual({});
  });

  it("creates named elements only", () => {
    expect(["p", "H1", "svg", "foreignObject", "iframe", "x-card"].map((n) => bindableElement(n))).toEqual([
      "p", "H1", "svg", null, null, null,
    ]);
  });

  it("binds named attributes only", () => {
    const named = { "data-a": "1", "aria-label": "a", tabIndex: 0, strokeWidth: 1, htmlFor: "a" };
    expect(bindableProps({ ...named, other: "a", popover: "a" }, "div", [])).toEqual(named);
  });

  it.each([
    ["s-tyle", { a: "b" }],
    ["CLASS", { a: true }],
    ["class", { toString: "x" }],
    ["style", { "set-property": "x" }],
    ["style", { "to-string": "x" }],
  ])("checks every name in one written form (%#)", (name, value) => {
    expect(bindableProps({ [name]: value }, "div", [])).toEqual({});
  });

  it("binds flat style and class values", () => {
    const props = { style: { color: "red", fontSize: 2 }, class: ["a", "b"], title: null };
    expect(bindableProps(props, "div", [])).toEqual(props);
    expect(bindableProps({ class: { "a:b": true } }, "div", [])).toHaveProperty("class");
  });

  it("passes a component only the named props, as plain data", () => {
    const rules = { props: ["rows", "href", "data", "tag", "ref", "run"], elementProps: ["tag"] };
    const deep = Array.from({ length: 20_000 }).reduce<unknown>((child) => [child], "a");
    const props = {
      rows: [{ t: "08:00", __v_isVNode: true, $$typeof: "a", at: new Date(), f: () => 1 }],
      data: "a:b",
      tag: "iframe",
      ref: "a",
      run: () => 1,
      other: "a",
    };
    expect(componentProps(props, rules, [])).toEqual({ rows: [{ t: "08:00" }], data: "a:b" });
    expect(componentProps(props, rules, ["t"])).toEqual({ rows: [{}], data: "a:b" });
    expect(componentProps({ rows: deep }, rules, [])).toHaveProperty("rows");
    expect(componentProps(props, undefined, [])).toEqual({});
  });

  it("checks the address in a component's URL props", () => {
    const rules = { props: ["href", "to"], anyUrlProps: ["to"] };
    const address = " java\tscript:void(0)";
    expect(componentProps({ href: address, to: address }, rules, [])).toEqual({ to: address });
    expect(componentProps({ href: "app:open" }, rules, [])).toEqual({ href: "app:open" });
  });

  it("applies the text key and address rules at every depth", () => {
    const rules = { props: ["x", "links", "ctaHref"] };
    const script = "javascript:void(0)";
    expect(componentProps({ x: { t: ["a"], n: { t: 1 } } }, rules, ["t"])).toEqual({ x: { n: { t: 1 } } });
    expect(
      componentProps({ links: [{ label: "a:b", to: script, deep: { imageUrl: [script] } }], ctaHref: script }, rules, []),
    ).toEqual({ links: [{ label: "a:b", deep: { imageUrl: [] } }] });
  });

  it("returns the value itself where nothing is left out", () => {
    const content = { type: "doc", content: [{ type: "paragraph" }] };
    expect(componentProps({ content }, { props: ["content"] }, []).content).toBe(content);
    expect(plainData(content, [])).toBe(content);
  });

  it("says once that a component lists no props", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    componentProps({ a: 1 }, { componentName: "Card" }, []);
    componentProps({ a: 1 }, { componentName: "Card" }, []);
    expect(warn.mock.calls).toEqual([[expect.stringContaining('"Card"')]]);
    warn.mockRestore();
  });

  it.each(["constructor", "value-of", "__proto__", "toString"])("finds no inherited name (%#)", (name) => {
    expect(storedName(name)).toBe("");
    expect(new CraftNodeResolver({}).resolve(name)).toBeUndefined();
  });
});

describe("names and warnings", () => {
  it("checks plural address names", () => {
    const rules = { props: ["links", "urls"] };
    expect(componentProps({ links: ["javascript:void(0)", "a"], urls: ["a:b"] }, rules, [])).toEqual({
      links: ["a"],
      urls: ["a:b"],
    });
  });

  it("binds no name on an image or a form", () => {
    expect(bindableProps({ name: "a" }, "img", [])).toEqual({});
    expect(bindableProps({ NAME: "a" }, "FORM", [])).toEqual({});
    expect(bindableProps({ name: "a" }, "input", [])).toEqual({ name: "a" });
  });
});
