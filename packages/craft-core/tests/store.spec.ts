import { describe, expect, it, vi } from "vitest";
import { createEditorStore } from "../src/store/editor";
import { createIndicatorStore } from "../src/store/indicator";
import { CraftNode } from "../src/craftNode";
import CraftNodeResolver from "../src/CraftNodeResolver";

const node = (uuid: string): CraftNode => ({
  uuid,
  componentName: "Text",
  props: {},
  slots: {},
});

describe("createEditorStore", () => {
  it("notifies a subscriber when an action changes state", () => {
    const store = createEditorStore();
    const listener = vi.fn();
    store.subscribe(listener);

    store.setNodes([node("a")]);
    expect(listener).toHaveBeenCalled();
    expect(store.nodeMap.has("a")).toBe(true);
  });

  it("stops notifying after the returned unsubscribe runs", () => {
    const store = createEditorStore();
    const listener = vi.fn();
    const unsubscribe = store.subscribe(listener);

    unsubscribe();
    store.enable();
    expect(listener).not.toHaveBeenCalled();
  });

  it("keeps separate instances isolated", () => {
    const a = createEditorStore();
    const b = createEditorStore();

    a.setNodes([node("a")]);
    a.enable();

    expect(b.nodeMap.size).toBe(0);
    expect(b.enabled).toBe(false);
  });

  it("resets state with $reset", () => {
    const store = createEditorStore();
    store.setNodes([node("a")]);
    store.enable();

    store.$reset();

    expect(store.nodeMap.size).toBe(0);
    expect(store.enabled).toBe(false);
  });

  it("notifies once after setNodes, never of the empty page mid-action", () => {
    const store = createEditorStore();
    store.setNodes([node("a")]);

    const seen: number[] = [];
    store.subscribe(() => seen.push(store.nodeMap.size));
    store.setNodes([node("b")]);

    expect(seen).toEqual([1]);
  });

  it("notifies once after a move, never of the node half-moved", () => {
    const store = createEditorStore();
    store.setResolver(new CraftNodeResolver({}));
    const child = node("c");
    child.parentUuid = "p";
    const parent: CraftNode = {
      ...node("p"),
      componentName: "CraftCanvas",
      slots: { default: [child] },
    };
    const target: CraftNode = {
      ...node("q"),
      componentName: "CraftCanvas",
      slots: { default: [] },
    };
    store.setNodes([parent, target]);

    const seen: number[] = [];
    store.subscribe(() =>
      seen.push(store.nodeMap.get("q")!.slots!.default.length),
    );
    store.appendNodeTo(store.nodeMap.get("c")!, store.nodeMap.get("q")!);

    expect(seen).toEqual([1]);
  });
});

describe("createIndicatorStore", () => {
  it("notifies a subscriber when an action changes state", () => {
    const store = createIndicatorStore();
    const listener = vi.fn();
    store.subscribe(listener);

    store.show();
    expect(listener).toHaveBeenCalled();
    expect(store.isShown).toBe(true);
  });

  it("notifies once when pointBefore positions the bar", () => {
    const store = createIndicatorStore();
    const listener = vi.fn();
    store.subscribe(listener);

    store.pointBefore(document.createElement("div"));
    expect(listener).toHaveBeenCalledTimes(1);
    expect(store.isShown).toBe(true);
  });
});
