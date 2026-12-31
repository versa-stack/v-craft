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

  it("runs an action destructured from the store against that store", () => {
    const store = createEditorStore();
    store.setNodes([node("a")]);
    const { selectNode } = store;

    expect(() => selectNode(store.nodeMap.get("a")!)).not.toThrow();
    expect(store.selectedUuid).toBe("a");
  });

  it("lets a destructured action reach a replaced action through the store", () => {
    const store = createEditorStore();
    const { setNodes } = store;
    const replacement = vi.fn();
    store.clear = replacement;

    setNodes([node("a")]);
    expect(replacement).toHaveBeenCalled();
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

  it("keeps a hidden child hidden when its parent is hidden and shown again", () => {
    const store = createEditorStore();
    const hiddenChild: CraftNode = { ...node("hidden"), visible: false };
    const plainChild = node("plain");
    const parent: CraftNode = {
      ...node("parent"),
      componentName: "CraftCanvas",
      slots: { default: [hiddenChild, plainChild] },
    };
    store.setNodes([parent]);

    store.toggleNodeVisibility(store.nodeMap.get("parent")!);
    expect(store.nodeMap.get("parent")?.visible).toBe(false);
    expect(store.nodeMap.get("hidden")?.visible).toBe(false);
    expect(store.nodeMap.get("plain")?.visible).toBeUndefined();

    store.toggleNodeVisibility(store.nodeMap.get("parent")!);
    expect(store.nodeMap.get("parent")?.visible).toBe(true);
    expect(store.nodeMap.get("hidden")?.visible).toBe(false);
    expect(store.nodeMap.get("plain")?.visible).toBeUndefined();
  });
});

describe("createIndicatorStore", () => {
  it("runs an action destructured from the store against that store", () => {
    const store = createIndicatorStore();
    const { show } = store;

    expect(() => show()).not.toThrow();
    expect(store.isShown).toBe(true);
  });

  it("lets a destructured action reach a replaced action through the store", () => {
    const store = createIndicatorStore();
    const { pointBefore } = store;
    const replacement = vi.fn();
    store.show = replacement;

    pointBefore(document.createElement("div"));
    expect(replacement).toHaveBeenCalled();
  });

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
