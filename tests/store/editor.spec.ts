import { freshStores } from "../helpers";
import { v4 as uuidv4 } from "uuid";
import { beforeEach, describe, expect, it } from "vitest";
import { createApp, defineComponent, nextTick, ref, watchEffect } from "vue";
import { CraftNodeResolver, createVCraftEditorStore } from "../../src";
import { useEditor } from "../../src/store/editor";
import { CraftNode } from "../../src/lib/craftNode";

describe("useEditor", () => {
  let stores: ReturnType<typeof freshStores>;
  beforeEach(() => {
    stores = freshStores();
  });

  const createTestNode = (
    overrides: Partial<CraftNode<any>> = {},
  ): CraftNode<any> => ({
    slots: {},
    componentName: "TestComponent",
    props: {},
    uuid: uuidv4(),
    visible: true,
    ...overrides,
  });

  it("should initialize with empty state", () => {
    const store = stores.editor;
    expect(store.nodeMap.size).toBe(0);
    expect(store.rootNodes).toEqual([]);
    expect(store.selectedUuid).toBeNull();
    expect(store.draggedNode).toBeNull();
    expect(store.enabled).toBe(false);
    expect(store.nodeRefsRecord).toEqual({});
    expect(store.nodeRuntimeProps).toEqual({});
    expect(store.pageState).toEqual({});
  });

  it("should set and clear nodes", () => {
    const store = stores.editor;
    const rootNode = createTestNode({ componentName: "CraftCanvas" });
    const childNode = createTestNode({ parentUuid: rootNode.uuid });
    rootNode.slots = { default: [childNode] };

    store.setNodes([rootNode]);
    expect(store.nodeMap.size).toBe(2);
    expect(store.rootNodes).toEqual([rootNode.uuid]);

    store.clear();
    expect(store.nodeMap.size).toBe(0);
    expect(store.rootNodes).toEqual([]);
  });

  it("should toggle node visibility", () => {
    const store = stores.editor;
    const testNode = createTestNode();

    store.setNodes([testNode]);
    store.toggleNodeVisibility(testNode);

    const updatedNode = store.nodeMap.get(testNode.uuid);
    expect(updatedNode?.visible).toBe(false);
  });

  it("should update node props", () => {
    const store = stores.editor;
    const testNode = createTestNode({ props: { foo: "bar" } });

    store.setNodes([testNode]);
    store.updateNodeProps(testNode.uuid, { foo: "baz", newProp: 123 });

    const updatedNode = store.nodeMap.get(testNode.uuid);
    expect(updatedNode?.props).toEqual({ foo: "baz", newProp: 123 });
  });

  it("should select and drag nodes", () => {
    const store = stores.editor;
    const testNode = createTestNode();

    store.selectNode(testNode);
    expect(store.selectedUuid).toBe(testNode.uuid);

    store.dragNode(testNode);
    expect(store.draggedNode?.uuid).toBe(testNode.uuid);
  });

  it("converts a selected simple text node in place within a named slot", () => {
    const store = stores.editor;
    const child = createTestNode({ componentName: "CraftComponentSimpleText", props: { content: "Hello" } });
    const root = createTestNode({ slots: { header: [child] } });
    store.setNodes([root]);
    store.selectNode(child);
    const notifiedNodes: (CraftNode | undefined)[] = [];
    const unsubscribe = store.subscribe(() => {
      notifiedNodes.push(store.nodeMap.get(root.uuid)?.slots.header[0]);
    });
    const converted = store.convertSimpleTextToRichText(child.uuid);
    unsubscribe();

    expect(converted).toMatchObject({ uuid: child.uuid, parentUuid: root.uuid, componentName: "CraftComponentRichText" });
    expect(store.nodeMap.get(root.uuid)?.slots.header[0]).toBe(store.nodeMap.get(child.uuid));
    expect(store.nodeTree[0].slots.header[0]).toEqual(converted);
    expect(store.selectedNode).toEqual(converted);
    expect(notifiedNodes).toEqual([converted]);
  });

  it("does not convert missing, linked, or non-simple text nodes", () => {
    const store = stores.editor;
    const other = createTestNode();
    const linked = createTestNode({ componentName: "CraftComponentSimpleText", link: { page: "page", node: "text" } });
    store.setNodes([other, linked]);

    expect(store.convertSimpleTextToRichText("missing")).toBeNull();
    expect(store.convertSimpleTextToRichText(linked.uuid)).toBeNull();
    expect(store.convertSimpleTextToRichText(other.uuid)).toBeNull();
  });

  it("undoes a conversion so the stored node equals the one before", () => {
    const store = stores.editor;
    const child = createTestNode({
      componentName: "CraftComponentSimpleText",
      props: { content: "Hello", componentName: "p" },
    });
    const root = createTestNode({ slots: { default: [child] } });
    store.setNodes([root]);
    const before = store.nodeMap.get(child.uuid);
    store.convertSimpleTextToRichText(child.uuid);
    expect(store.nodeMap.get(child.uuid)?.componentName).toBe("CraftComponentRichText");

    expect(store.undoRichTextConversion(child.uuid)).toBe(true);
    expect(store.nodeMap.get(child.uuid)).toEqual(before);
    expect(store.nodeMap.get(child.uuid)).not.toBe(before);
    expect(store.undoRichTextConversion(child.uuid)).toBe(false);
  });

  it("converts a rich text node back to simple text", () => {
    const store = stores.editor;
    const child = createTestNode({
      componentName: "CraftComponentSimpleText",
      props: { content: "Hello", componentName: "p" },
    });
    store.setNodes([createTestNode({ slots: { default: [child] } })]);
    store.convertSimpleTextToRichText(child.uuid);
    const plain = store.convertRichTextToSimpleText(child.uuid);

    expect(plain).toMatchObject({
      uuid: child.uuid,
      componentName: "CraftComponentSimpleText",
      props: { content: "Hello", componentName: "p" },
    });
    expect(store.undoRichTextConversion(child.uuid)).toBe(false);
    expect(store.convertRichTextToSimpleText("missing")).toBeNull();
    expect(store.convertRichTextToSimpleText(child.uuid)).toBeNull();
  });

  it("should remove nodes", () => {
    const store = stores.editor;
    const parentNode = createTestNode({ componentName: "CraftCanvas" });
    const childNode = createTestNode({ parentUuid: parentNode.uuid });
    parentNode.slots = { default: [childNode] };

    store.setNodes([parentNode]);
    store.removeNode(childNode);

    expect(store.nodeMap.has(childNode.uuid)).toBe(false);
    expect(store.nodeMap.get(parentNode.uuid)?.slots.default).toEqual([]);
  });

  it("should append nodes", () => {
    const store = stores.editor;
    const resolver = new CraftNodeResolver<any>();
    store.setResolver(resolver);

    const parentNode = createTestNode({ componentName: "CraftCanvas" });
    const childNode = createTestNode();

    store.setNodes([parentNode]);
    store.appendNodeTo(childNode, parentNode);

    const updatedParent = store.nodeMap.get(parentNode.uuid);
    expect(updatedParent?.slots.default[0].uuid).toBe(childNode.uuid);
    expect(store.nodeMap.get(childNode.uuid)?.parentUuid).toBe(parentNode.uuid);
  });

  it("should prepend nodes", () => {
    const store = stores.editor;
    const resolver = new CraftNodeResolver<any>();
    store.setResolver(resolver);

    const parentNode = createTestNode({ componentName: "CraftCanvas" });
    const existingChild = createTestNode({ parentUuid: parentNode.uuid });
    parentNode.slots = { default: [existingChild] };
    const newChild = createTestNode();

    store.setNodes([parentNode, existingChild]);
    store.prependNodeTo(newChild, parentNode);

    const updatedParent = store.nodeMap.get(parentNode.uuid);
    expect(updatedParent?.slots.default.map((c) => c.uuid)).toEqual([
      newChild.uuid,
      existingChild.uuid,
    ]);
  });

  it("should insert nodes before and after", () => {
    const store = stores.editor;
    const resolver = new CraftNodeResolver<any>();
    store.setResolver(resolver);

    const parentNode = createTestNode({ componentName: "CraftCanvas" });
    const child1 = createTestNode({ parentUuid: parentNode.uuid });
    const child2 = createTestNode({ parentUuid: parentNode.uuid });
    parentNode.slots = { default: [child1, child2] };
    const newNode = createTestNode();

    store.setNodes([parentNode, child1, child2]);

    store.insertNodeBefore(newNode, child2);
    expect(
      store.nodeMap.get(parentNode.uuid)?.slots.default.map((c) => c.uuid),
    ).toEqual([child1.uuid, newNode.uuid, child2.uuid]);

    const anotherNode = createTestNode();
    store.insertNodeAfter(anotherNode, child2);
    expect(
      store.nodeMap.get(parentNode.uuid)?.slots.default.map((c) => c.uuid),
    ).toEqual([child1.uuid, newNode.uuid, child2.uuid, anotherNode.uuid]);
  });

  it("should handle events context", () => {
    const store = stores.editor;
    const context = { foo: "bar" };
    store.setEventsContext(context);
    expect(store.eventsContext).toEqual(context);
  });

  it("should return correct getters", () => {
    const store = stores.editor;
    const rootNode = createTestNode({ componentName: "CraftCanvas" });
    const childNode = createTestNode({ parentUuid: rootNode.uuid });
    rootNode.slots = { default: [childNode] };

    store.setNodes([rootNode]);
    store.selectNode(childNode);

    expect(store.hasNodes).toBe(true);
    expect(store.selectedNode?.uuid).toBe(childNode.uuid);
    expect(store.allNodes.length).toBe(2);
    expect(store.nodeTree.length).toBe(1);
    expect(store.nodeTree[0].slots.default.length).toBe(1);
  });

  it("should ensure nodeTree always represents the actual state of nodeMap", () => {
    const store = stores.editor;
    const resolver = new CraftNodeResolver<any>();
    store.setResolver(resolver);

    const rootNode = createTestNode({ componentName: "CraftCanvas" });
    const child1 = createTestNode({ parentUuid: rootNode.uuid });
    const child2 = createTestNode({ parentUuid: rootNode.uuid });
    const grandchild1 = createTestNode({ parentUuid: child1.uuid });
    rootNode.slots = { default: [child1, child2] };
    child1.slots = { default: [grandchild1] };

    store.setNodes([rootNode]);

    const verifyNodeTreeConsistency = (_operation: string) => {
      const flattenTree = (nodes: CraftNode<any>[]): string[] => {
        return nodes.flatMap((node) => [
          node.uuid,
          ...Object.values(node.slots || {})
            .flat()
            .flatMap((child) => flattenTree([child])),
        ]);
      };

      const treeUuids = flattenTree(store.nodeTree);
      const mapUuids = Array.from(store.nodeMap.keys());
      expect(new Set(treeUuids)).toEqual(new Set(mapUuids));
      expect(treeUuids.length).toBe(mapUuids.length);
    };

    verifyNodeTreeConsistency("initial setup");

    store.removeNode(child2);
    verifyNodeTreeConsistency("removing child2");

    const newChild = createTestNode();
    store.appendNodeTo(newChild, rootNode);
    verifyNodeTreeConsistency("appending newChild");

    store.insertNodeBefore(grandchild1, child1);
    verifyNodeTreeConsistency("inserting grandchild1 before child1");

    store.updateNodeProps(child1.uuid, { testProp: "updated" });
    verifyNodeTreeConsistency("updating child1 props");

    store.toggleNodeVisibility(newChild);
    verifyNodeTreeConsistency("toggling newChild visibility");

    expect(store.nodeTree.length).toBe(1); // Root node
    expect(store.nodeTree[0].slots.default.length).toBe(3); // grandchild1, child1, newChild
    expect(store.nodeTree[0].slots.default[1].slots.default.length).toBe(0); // child1 no longer has children
    expect(store.nodeMap.size).toBe(4); // root, grandchild1, child1, newChild
  });

  it("should add new nodes to nodeMap when appending", () => {
    const store = stores.editor;
    const resolver = new CraftNodeResolver<any>();
    store.setResolver(resolver);

    const parentNode = createTestNode({ componentName: "CraftCanvas" });
    const newChildNode = createTestNode(); // This node is not in the nodeMap yet

    store.setNodes([parentNode]);
    store.appendNodeTo(newChildNode, parentNode);

    expect(store.nodeMap.has(newChildNode.uuid)).toBe(true);
    expect(store.nodeMap.get(parentNode.uuid)?.slots.default).toContainEqual(
      newChildNode,
    );
  });

  it("should add new nodes to nodeMap when prepending", () => {
    const store = stores.editor;
    const resolver = new CraftNodeResolver<any>();
    store.setResolver(resolver);

    const parentNode = createTestNode({ componentName: "CraftCanvas" });
    const newChildNode = createTestNode(); // This node is not in the nodeMap yet

    store.setNodes([parentNode]);
    store.prependNodeTo(newChildNode, parentNode);

    expect(store.nodeMap.has(newChildNode.uuid)).toBe(true);
    expect(store.nodeMap.get(parentNode.uuid)?.slots.default[0]).toEqual(
      newChildNode,
    );
  });

  it("should add new nodes to nodeMap when inserting before", () => {
    const store = stores.editor;
    const resolver = new CraftNodeResolver<any>();
    store.setResolver(resolver);

    const parentNode = createTestNode({ componentName: "CraftCanvas" });
    const existingChild = createTestNode({ parentUuid: parentNode.uuid });
    parentNode.slots = { default: [existingChild] };
    const newNode = createTestNode(); // This node is not in the nodeMap yet

    store.setNodes([parentNode, existingChild]);
    store.insertNodeBefore(newNode, existingChild);

    expect(store.nodeMap.has(newNode.uuid)).toBe(true);
    expect(store.nodeMap.get(parentNode.uuid)?.slots.default[0]).toEqual(
      newNode,
    );
  });

  it("should add new nodes to nodeMap when inserting after", () => {
    const store = stores.editor;
    const resolver = new CraftNodeResolver<any>();
    store.setResolver(resolver);

    const parentNode = createTestNode({ componentName: "CraftCanvas" });
    const existingChild = createTestNode({ parentUuid: parentNode.uuid });
    parentNode.slots = { default: [existingChild] };
    const newNode = createTestNode(); // This node is not in the nodeMap yet

    store.setNodes([parentNode, existingChild]);
    store.insertNodeAfter(newNode, existingChild);

    expect(store.nodeMap.has(newNode.uuid)).toBe(true);
    expect(store.nodeMap.get(parentNode.uuid)?.slots.default[1]).toEqual(
      newNode,
    );
  });

  it("should initialize slots from resolver when setNodes is called with canvas nodes", () => {
    const store = stores.editor;
    const resolver = new CraftNodeResolver<any>({
      MultiSlotComponent: {
        componentName: "MultiSlotComponent",
        slots: ["header", "body"],
      },
    });
    store.setResolver(resolver);

    const canvasNode = createTestNode({
      componentName: "CraftCanvas",
      props: { componentName: "MultiSlotComponent" },
      slots: {},
    });

    store.setNodes([canvasNode]);

    const updatedNode = store.nodeMap.get(canvasNode.uuid);
    expect(updatedNode?.slots).toHaveProperty("header");
    expect(updatedNode?.slots).toHaveProperty("body");
    expect(updatedNode?.slots.header).toEqual([]);
    expect(updatedNode?.slots.body).toEqual([]);
  });

  describe("setNodeRuntimeProps", () => {
    it("creates a runtime props entry for a uuid with no prior entry", () => {
      const store = stores.editor;
      store.setNodeRuntimeProps("node-1", { value: "typed" });
      expect(store.nodeRuntimeProps["node-1"]).toEqual({ value: "typed" });
    });

    it("merges into an existing entry instead of replacing it", () => {
      const store = stores.editor;
      store.setNodeRuntimeProps("node-1", { value: "typed" });
      store.setNodeRuntimeProps("node-1", { disabled: true });
      expect(store.nodeRuntimeProps["node-1"]).toEqual({
        value: "typed",
        disabled: true,
      });
    });

    it("overwrites only the keys provided in the patch", () => {
      const store = stores.editor;
      store.setNodeRuntimeProps("node-1", { value: "first" });
      store.setNodeRuntimeProps("node-1", { value: "second" });
      expect(store.nodeRuntimeProps["node-1"]).toEqual({ value: "second" });
    });

    it("keeps separate uuids independent", () => {
      const store = stores.editor;
      store.setNodeRuntimeProps("node-1", { value: "a" });
      store.setNodeRuntimeProps("node-2", { value: "b" });
      expect(store.nodeRuntimeProps["node-1"]).toEqual({ value: "a" });
      expect(store.nodeRuntimeProps["node-2"]).toEqual({ value: "b" });
    });
  });
});

describe("app scoping", () => {
  const mountInApp = () => {
    let store: ReturnType<typeof useEditor> | undefined;
    const Probe = defineComponent({
      setup: () => {
        store = useEditor();
        return () => null;
      },
    });
    const app = createApp(Probe);
    app.mount(document.createElement("div"));
    return { app, store: store! };
  };

  it("exports a factory so a subtree can get its own store", () => {
    const own = createVCraftEditorStore();
    expect(own.nodeMap.size).toBe(0);
    expect(own).not.toBe(createVCraftEditorStore());
    expect(own).not.toBe(useEditor());
  });

  it("never shares one store between two apps", () => {
    const a = mountInApp();
    const b = mountInApp();
    expect(a.store).not.toBe(b.store);
    expect(a.store).not.toBe(useEditor());
    a.app.unmount();
    b.app.unmount();
  });

  it("finds the app's store inside app.runWithContext", () => {
    const { app, store } = mountInApp();
    expect(app.runWithContext(() => useEditor())).toBe(store);
    app.unmount();
  });
});

describe("destructured actions", () => {
  it("run against the store and keep its writes reactive", async () => {
    const store = createVCraftEditorStore();
    const seen = ref<boolean>();
    watchEffect(() => (seen.value = store.enabled));
    const { enable } = store;

    enable();
    expect(store.enabled).toBe(true);
    await nextTick();
    expect(seen.value).toBe(true);
  });
});
