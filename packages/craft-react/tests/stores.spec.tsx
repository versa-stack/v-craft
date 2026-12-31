import { act, createElement, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { CraftNode } from "@versa-stack/craft-core";
import {
  CraftEditorProvider,
  useEditor,
  useIndicator,
  type ReactEditorStore,
  type ReactIndicatorStore,
} from "../src/index";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean })
  .IS_REACT_ACT_ENVIRONMENT = true;

const node = (uuid: string): CraftNode => ({
  uuid,
  componentName: "X",
  props: {},
  slots: {},
});

const render = async (element: ReactNode) => {
  const host = document.createElement("div");
  document.body.appendChild(host);
  const root = createRoot(host);
  await act(async () => {
    root.render(element);
  });
  return { host, root };
};

const probe = (bag: { store?: ReactEditorStore }) =>
  function Probe() {
    bag.store = useEditor();
    return null;
  };

describe("CraftEditorProvider", () => {
  it("gives two providers separate stores", async () => {
    const a: { store?: ReactEditorStore } = {};
    const b: { store?: ReactEditorStore } = {};
    const Selected = ({ tag }: { tag: string }) => {
      const selectedUuid = useEditor((s) => s.selectedUuid);
      return createElement("i", null, `${tag}:${selectedUuid ?? "none"}`);
    };
    const { host } = await render(
      createElement(
        "section",
        null,
        createElement(
          CraftEditorProvider,
          null,
          createElement(probe(a)),
          createElement(Selected, { tag: "a" }),
        ),
        createElement(
          CraftEditorProvider,
          null,
          createElement(probe(b)),
          createElement(Selected, { tag: "b" }),
        ),
      ),
    );

    expect(a.store).toBeDefined();
    expect(b.store).toBeDefined();
    expect(a.store).not.toBe(b.store);

    await act(async () => {
      a.store!.selectNode(node("n1"));
    });

    expect(host.innerHTML).toContain("a:n1");
    expect(host.innerHTML).toContain("b:none");
  });

  it("gives two server requests separate stores", () => {
    const stores: ReactEditorStore[] = [];
    const Probe = () => {
      stores.push(useEditor());
      return null;
    };
    const page = () =>
      renderToString(
        createElement(CraftEditorProvider, null, createElement(Probe)),
      );
    page();
    page();
    expect(stores).toHaveLength(2);
    expect(stores[0]).not.toBe(stores[1]);
  });
});

describe("useEditor", () => {
  it("re-renders a selector only when the selection changes", async () => {
    const bag: { store?: ReactEditorStore } = {};
    let renders = 0;
    const Watcher = () => {
      renders++;
      return createElement(
        "b",
        null,
        useEditor((s) => s.selectedUuid) ?? "none",
      );
    };
    const { host } = await render(
      createElement(
        CraftEditorProvider,
        null,
        createElement(probe(bag)),
        createElement(Watcher),
      ),
    );
    expect(renders).toBe(1);

    await act(async () => {
      bag.store!.setEventsContext({ from: "test" });
    });
    expect(renders).toBe(1);
    expect(host.innerHTML).toContain("none");

    await act(async () => {
      bag.store!.selectNode(node("n2"));
    });
    expect(renders).toBe(2);
    expect(host.innerHTML).toContain("n2");
  });

  it("renders once per change for a selector returning a fresh object", async () => {
    const bag: { store?: ReactEditorStore } = {};
    let renders = 0;
    const seen: CraftNode[][] = [];
    const Watcher = () => {
      renders++;
      // allNodes builds a fresh array per call — the snapshot is cached per
      // change or React would complain it never stabilises.
      seen.push(useEditor((s) => s.allNodes));
      return null;
    };
    await render(
      createElement(
        CraftEditorProvider,
        null,
        createElement(probe(bag)),
        createElement(Watcher),
      ),
    );
    await act(async () => {
      bag.store!.setNodes([node("a"), node("b")]);
    });
    expect(renders).toBe(2);
    expect(seen.at(-1)!.map((n) => n.uuid)).toEqual(["a", "b"]);
  });

  it("lets a replaced action refuse a move", async () => {
    const bag: { store?: ReactEditorStore } = {};
    await render(
      createElement(CraftEditorProvider, null, createElement(probe(bag))),
    );
    const store = bag.store!;
    store.setNodes([node("a"), node("p")]);
    const before = store.nodeTree.map((n) => n.uuid);

    const move = vi.fn();
    store.appendNodeTo = move;

    await act(async () => {
      store.appendNodeTo(node("a"), node("p"));
    });

    expect(move).toHaveBeenCalledTimes(1);
    expect(store.nodeTree.map((n) => n.uuid)).toEqual(before);
    expect(store.nodeMap.get("p")!.slots.default ?? []).toHaveLength(0);
  });

  it("throws without a provider", () => {
    const Bare = () => {
      useEditor();
      return null;
    };
    expect(() => renderToString(createElement(Bare))).toThrow(
      "CraftEditorProvider",
    );
  });
});

describe("useIndicator", () => {
  it("re-renders a selector on indicator changes", async () => {
    const bag: { store?: ReactIndicatorStore } = {};
    const Watcher = () => {
      bag.store = useIndicator();
      return createElement("u", null, String(useIndicator((s) => s.visible)));
    };
    const { host } = await render(
      createElement(CraftEditorProvider, null, createElement(Watcher)),
    );
    expect(host.innerHTML).toContain("false");

    await act(async () => {
      bag.store!.show();
    });
    expect(host.innerHTML).toContain("true");
  });

  it("keeps each provider's indicator separate", async () => {
    const a: { store?: ReactIndicatorStore } = {};
    const b: { store?: ReactIndicatorStore } = {};
    const probeIndicator = (bag: { store?: ReactIndicatorStore }) =>
      function Probe() {
        bag.store = useIndicator();
        return null;
      };
    await render(
      createElement(
        "section",
        null,
        createElement(
          CraftEditorProvider,
          null,
          createElement(probeIndicator(a)),
        ),
        createElement(
          CraftEditorProvider,
          null,
          createElement(probeIndicator(b)),
        ),
      ),
    );
    expect(a.store).not.toBe(b.store);
  });
});
