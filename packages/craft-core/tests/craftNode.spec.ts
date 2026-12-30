import { describe, expect, it } from "vitest";
import { CraftNode, craftNodeInLink, craftNodeInCanvas, craftNodeIsAncestorOf } from "../src/craftNode";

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
