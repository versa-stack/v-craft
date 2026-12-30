import { describe, expect, it, vi } from "vitest";
import { createEditorStore } from "../src/store/editor";
import { createIndicatorStore } from "../src/store/indicator";
import { CraftNode } from "../src/craftNode";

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
});
