import { describe, expect, it } from "vitest";
import { itemsDatasource } from "../src/craftNode";
import { isPath, readFirst, readPath } from "../src/readPath";

const data = {
  items: [
    { id: 1, active: false, title: "a", tags: ["x"] },
    { id: 2, active: true, title: "b", tags: [] },
  ],
  $nav: [
    { name: "legal", children: ["imprint"] },
    { name: "mail@.home", children: null },
  ],
  "content-slug": "x",
  "a.b": 3,
  none: null,
};

describe("readPath: supported paths", () => {
  it.each([
    ["$", data],
    ["items[0].title", "a"],
    ["$.items.0.title", "a"],
    ["$.items[-1].title", "b"],
    ["$.items.length", 2],
    ["$.content-slug", "x"],
    ["$['a.b']", 3],
    ['$["content-slug"]', "x"],
    ["$.none", null],
    ["$.items[*].title", ["a", "b"]],
    ["$.items[0].tags[*]", ["x"]],
    ["$.items[1].tags[*]", undefined],
    ["$.items[*].tags", [["x"], []]],
    ["$.items[?(@.active)].title", ["b"]],
    ["$.items[?(@.active==true)].title", ["b"]],
    ["$.$nav[?(@.children)].name", ["legal"]],
    ["$.$nav[?(@.name=='legal' || @.name == \"shop\")].children", [["imprint"]]],
    ["$.$nav[?(@.name=='mail@.home')].name", ["mail@.home"]],
    ["$.items[?(@.missing.deep=='x')].id", undefined],
    ["$.items[7]", undefined],
  ])("%s", (path, expected) => expect(readPath(path, data)).toEqual(expected));

  it("reads the first match", () => {
    expect(readFirst("$.items[*].title", data)).toBe("a");
    expect(readFirst("", data)).toBeUndefined();
  });

  it("gives the entries of one matched list as rows", () => {
    const node = { uuid: "n", dataItems: "$.items[0].tags" } as never;
    expect(itemsDatasource(node, data)?.list).toEqual(["x"]);
  });
});

describe("readPath: an unsupported path gives undefined", () => {
  it.each([
    "$..title",
    "$.items[0,1]",
    "$.items[0:1]",
    "$.items[?(@.id==other)]",
    "$.items[?(@.active && @.id)]",
    "$.constructor",
    "$.items[",
    "",
    `$.${"a".repeat(300)}`,
    `$${".a".repeat(33)}`,
    undefined,
  ])("%j", (path) => {
    expect(isPath(path) && path !== "").toBe(false);
    expect(readPath(path, data)).toBeUndefined();
  });
});

describe("limits", () => {
  it("visits each value at most once per segment of the longest filter path", () => {
    const rows = Array.from({ length: 1_000 }, (_, id) => ({ id, cells: Array(100).fill({ id }) }));
    const terms = Array.from({ length: 28 }, () => "@.a=='x'").join("||");
    let reads = 0;
    const cell = Object.defineProperty({}, "a", { enumerable: true, get: () => ++reads && "y" });
    rows.forEach((row) => row.cells.fill(cell));
    const path = `$.rows[*].cells[?(${terms})]`;
    expect(path.length).toBeLessThanOrEqual(300);
    const start = performance.now();
    expect(readPath(path, { rows })).toBeUndefined();
    expect(performance.now() - start).toBeLessThan(2_000);
    // One read per cell lists the children, one per term compares.
    expect(reads).toBeLessThanOrEqual(100_000 * 32);
  });
});
