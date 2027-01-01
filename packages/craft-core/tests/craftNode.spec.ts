import { buildNodeEventHandlers, computeSlotChildren, resolveContextProps, resolveNodeContextProps } from "../src/renderTree";
import { describe, expect, it } from "vitest";
import { buildCraftNodeTree, createNodeBudget, enterLink, MAX_PAGE_NODES, CraftNode, craftNodeInLink, craftNodeInCanvas, craftNodeIsAncestorOf } from "../src/craftNode";
import { mapData } from "../src/mapData";

const linked = (uuid: string): CraftNode => ({
  uuid,
  componentName: "LinkedPage",
  props: {},
  slots: {},
  link: { page: "home", node: "header" },
});

const plain = (uuid: string, parentUuid?: string): CraftNode => ({
  uuid,
  componentName: "Block",
  props: {},
  slots: {},
  parentUuid,
});

describe("craft-core tree functions take a lookup and no store", () => {
  it("craftNodeInLink returns true for a node below a linked node", () => {
    const nodes = new Map<string, CraftNode>([
      ["linked", linked("linked")],
      ["deep", plain("deep", "mid")],
      ["mid", plain("mid", "linked")],
    ]);
    const lookup = (uuid: string) => nodes.get(uuid);

    expect(craftNodeInLink(lookup, nodes.get("deep")!)).toBe(true);
    expect(craftNodeInLink(lookup, nodes.get("mid")!)).toBe(true);
    expect(craftNodeInLink(lookup, plain("elsewhere"))).toBe(false);
  });

  it("craftNodeInCanvas and craftNodeIsAncestorOf read through the lookup", () => {
    const canvas: CraftNode = {
      uuid: "canvas",
      componentName: "CraftCanvas",
      props: {},
      slots: {},
    };
    const child = plain("child", "canvas");
    const grandchild = plain("grandchild", "child");
    const lookup = (uuid: string) =>
      new Map<string, CraftNode>([
        ["canvas", canvas],
        ["child", child],
        ["grandchild", grandchild],
      ]).get(uuid);

    expect(craftNodeInCanvas(lookup, grandchild)).toBe(true);
    expect(craftNodeInCanvas(lookup, canvas)).toBe(false);
    expect(craftNodeIsAncestorOf(lookup, canvas, grandchild)).toBe(true);
    expect(craftNodeIsAncestorOf(lookup, grandchild, canvas)).toBe(false);
  });
});

describe("stored names in mapping and interactions", () => {
  it("skips a target path it may not write", () => {
    const map = { data: { "a.constructor.b": "$.x", "prototype": "$.x", title: "$.x" } };
    expect(resolveContextProps(map, { data: { x: "1" } })).toEqual({ title: "1" });
  });

  it("binds no interaction named like a lifecycle hook", () => {
    const node = { interactions: [{ on: "vnodeMounted" }, { on: "onVnodeBeforeMount" }, { on: "click" }] };
    const handlers = buildNodeEventHandlers(node as never, { dispatch: () => 0 }, {}, {
      isBusy: () => false,
      setBusy: () => undefined,
    });
    expect(Object.keys(handlers)).toEqual(["click"]);
  });
});

describe("one broken node or mapping does not cost the page", () => {
  const node = (uuid: string, ...children: unknown[]) =>
    ({ uuid, componentName: "div", props: {}, slots: { default: children } }) as never as CraftNode;

  it("leaves out a child that is no node or contains itself", () => {
    const page = node("page", null, node("ok"));
    const loop = node("loop");
    loop.slots.default.push(page);
    page.slots.default.push(loop);
    buildCraftNodeTree(page);
    expect(page.slots.default.map((n) => n.uuid)).toEqual(["ok", "loop"]);
    expect(loop.slots.default).toEqual([]);
  });

  it("limits the depth", () => {
    const page = Array.from({ length: 20_000 }).reduce<CraftNode>((child, _, i) => node(`n${i}`, child), node("leaf"));
    expect(() => buildCraftNodeTree(page)).not.toThrow();
  });

  it("ends a link that leads back to itself", () => {
    const link = { page: "a", node: "b" };
    expect(enterLink(link, enterLink(link)!)).toBeNull();
  });

  it("writes own properties only", () => {
    const map = { data: { "toString.x": "$.x", "a[": "$[", title: "$.x" } };
    expect(resolveContextProps(map, { data: { x: "1" } })).toMatchObject({ title: "1" });
    expect(Object.prototype.toString).not.toHaveProperty("x");
  });

  it("prefills from own fields only", () => {
    const field = { props: { name: "constructor" } } as never as CraftNode;
    expect(resolveNodeContextProps(field, { data: {} })).toEqual({});
  });

  it("handles DOM events and listed events only", () => {
    const handlers = buildNodeEventHandlers(
      { interactions: [{ on: "click" }, { on: "saved" }, { on: "other" }] } as never,
      { dispatch: () => 0 },
      {},
      { isBusy: () => false, setBusy: () => undefined },
      ["saved"],
    );
    expect(Object.keys(handlers)).toEqual(["click", "saved"]);
  });

  it("keeps the other patches beside a broken one", () => {
    const patch = { patchSource: "value", toPath: "a", value: 1, fromPath: "$", type: "single" };
    const config = (patches: unknown) => ({ type: "single", fromPath: "$", patches }) as never;
    expect(mapData({}, config([null, { ...patch, toPath: null }, patch]), null).item).toEqual({ a: 1 });
    expect(() => mapData({}, config(undefined), null)).not.toThrow();
  });

  it("limits the nodes of one page render", () => {
    const budget = createNodeBudget(5);
    const rows = { type: "list" as const, list: Array.from({ length: 100 }, () => ({})) };
    const slot = [node("a"), node("b")];
    expect(computeSlotChildren(rows, slot, "default", budget)).toHaveLength(5);
    expect(computeSlotChildren(rows, slot, "default", budget)).toHaveLength(0);
    const page = node("page", ...Array.from({ length: MAX_PAGE_NODES + 5 }, (_, i) => node(`n${i}`)));
    expect(buildCraftNodeTree(page).slots.default).toHaveLength(MAX_PAGE_NODES - 1);
  });
});
