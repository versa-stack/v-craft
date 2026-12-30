import { v4 as uuidv4 } from "uuid";
import {
  CraftLinkResolver,
  CraftNode,
  craftNodeCanBeChildOf,
  craftNodeCanBeSiblingOf,
  CraftNodeDatasource,
  CraftNodeLookup,
  initializeSlotsFromResolver,
  isVisible,
  resolveNodeName,
} from "../craftNode";
import CraftNodeResolver from "../CraftNodeResolver";
import { createStoreNotifier } from "./notify";

export interface EditorState<T = unknown, C = unknown> {
  nodeMap: Map<string, CraftNode>;
  rootNodes: string[];
  selectedUuid: string | null;
  draggedNode: CraftNode | null;
  enabled: boolean;
  nodeRefsRecord: Record<string, HTMLElement>;
  resolver: CraftNodeResolver<T, C> | null;
  eventsContext: Record<string, unknown>;
  nodeDataMap: Record<string, CraftNodeDatasource | null>;
  draggingDisabled: boolean;
  /** Live runtime props written by event handlers or captured from value-bearing nodes, by uuid. */
  nodeRuntimeProps: Record<string, Record<string, unknown>>;
  /** Page-scoped bag shared across event handlers, e.g. a pending flag. */
  pageState: Record<string, unknown>;
  linkResolver: CraftLinkResolver | null;
  /** Resolved subtree per linked instance uuid; null is a broken link. Never part of nodeMap or nodeTree. */
  linkedTrees: Record<string, CraftNode | null>;
}

const initialState = <T, C>(): EditorState<T, C> => ({
  nodeMap: new Map(),
  rootNodes: [],
  selectedUuid: null,
  draggedNode: null,
  enabled: false,
  nodeRefsRecord: {},
  resolver: null,
  eventsContext: {},
  nodeDataMap: {},
  draggingDisabled: false,
  nodeRuntimeProps: {},
  pageState: {},
  linkResolver: null,
  linkedTrees: {},
});

/**
 * The editor and drop state as a plain factory, framework-free: a thin
 * framework layer makes it reactive or subscribes to it. `subscribe` fires
 * after any action changed the store.
 */
export function createEditorStore<T = unknown, C = unknown>() {
  const { batch, notify, subscribe } = createStoreNotifier();

  const store = {
    ...initialState<T, C>(),

    clear() {
      this.nodeMap.clear();
      this.rootNodes = [];
      this.selectedUuid = null;
      this.draggedNode = null;
      this.nodeRefsRecord = {};
      this.draggingDisabled = false;
      notify();
    },

    $reset() {
      Object.assign(this, initialState<T, C>());
      notify();
    },

    enable() {
      this.enabled = true;
      notify();
    },

    disable() {
      this.enabled = false;
      notify();
    },

    disableDragging() {
      this.draggingDisabled = true;
      notify();
    },
    enableDragging() {
      this.draggingDisabled = false;
      notify();
    },

    setResolver(resolver: CraftNodeResolver<T, C>) {
      this.resolver = resolver;
      notify();
    },

    setLinkResolver(resolveLink: CraftLinkResolver | null) {
      this.linkResolver = resolveLink;
      notify();
    },

    async resolveLinkedNode(craftNode: CraftNode) {
      if (!craftNode.link || !this.linkResolver) return;
      const resolved = await this.linkResolver(craftNode.link).catch(
        () => null,
      );
      this.linkedTrees[craftNode.uuid] = resolved;
      notify();
    },

    setNodeRef(craftNode: CraftNode, ref: HTMLElement) {
      this.nodeRefsRecord[craftNode.uuid] = ref;
      notify();
    },

    toggleNodeVisibility(craftNode: CraftNode) {
      const node = this.nodeMap.get(craftNode.uuid);
      if (node) {
        node.visible = !isVisible(node);
        if (node.slots) {
          const setVisibility = (n: CraftNode) => {
            n.visible = node.visible;
            if (n.slots) {
              Object.values(n.slots).forEach((slotChildren) => {
                slotChildren.forEach((child) => setVisibility(child));
              });
            }
            this.nodeMap.set(n.uuid, n);
            return n;
          };
          Object.values(node.slots).forEach((slotChildren) => {
            slotChildren.forEach((child) => setVisibility(child));
          });
        }
        this.nodeMap.set(node.uuid, node);
      }
      notify();
    },

    setNodeData(uuid: string, data: CraftNodeDatasource | null) {
      this.nodeDataMap[uuid] = data;
      notify();
    },

    updateNodeProps(nodeUuid: string, newProps: Record<string, unknown>) {
      const node = this.nodeMap.get(nodeUuid);
      if (node) {
        Object.assign(node.props, newProps);
      }
      notify();
    },

    replaceNode(nodeUuid: string, node: CraftNode) {
      const existing = this.nodeMap.get(nodeUuid);
      if (!existing) return;

      const parent = existing.parentUuid
        ? this.nodeMap.get(existing.parentUuid)
        : undefined;
      this.nodeMap.set(nodeUuid, node);
      for (const children of Object.values(parent?.slots ?? {})) {
        const index = children.findIndex((child) => child.uuid === nodeUuid);
        if (index !== -1) children[index] = node;
      }
      notify();
    },

    updateNodeSlotsPropsPropsMap(
      nodeUuid: string,
      slotsPropsPropsMap: Record<string, Record<string, unknown>>,
    ) {
      const node = this.nodeMap.get(nodeUuid);
      if (node) {
        node.slotsPropsPropsMap = slotsPropsPropsMap;
      }
      notify();
    },

    setNodes(nodes: CraftNode[]) {
      this.clear();
      this.rootNodes = [];

      const addNode = (node: CraftNode) => {
        if (node.link) {
          const { uuid, parentUuid, link, label } = node;
          this.nodeMap.set(uuid, {
            uuid,
            parentUuid,
            link,
            label,
            slots: {},
          } as CraftNode);
          if (!parentUuid) this.rootNodes.push(uuid);
          return;
        }

        if (this.resolver && node.componentName === "CraftCanvas") {
          initializeSlotsFromResolver(node, this.resolver);
        }

        const initializedSlots: Record<string, CraftNode[]> = node.slots
          ? {}
          : { default: [] };
        if (node.slots) {
          Object.keys(node.slots).forEach((slotName) => {
            initializedSlots[slotName] = [];
          });
        }

        this.nodeMap.set(node.uuid, { ...node, slots: initializedSlots });
        if (!node.parentUuid) {
          this.rootNodes.push(node.uuid);
        }

        if (node.slots) {
          Object.entries(node.slots).forEach(([slotName, slotChildren]) => {
            slotChildren.forEach((child) => {
              child.parentUuid = node.uuid;
              addNode(child);
              if (!this.nodeMap.get(node.uuid)!.slots[slotName]) {
                this.nodeMap.get(node.uuid)!.slots[slotName] = [];
              }
              this.nodeMap
                .get(node.uuid)!
                .slots[slotName].push(
                  child.link ? this.nodeMap.get(child.uuid)! : child,
                );
            });
          });
        }
      };

      nodes.forEach(addNode);
      notify();
    },

    addNodeRecursively(node: CraftNode, parentUuid: string | null = null) {
      const uuid = node.uuid || uuidv4();
      const newNode = { ...node, uuid, parentUuid };
      this.nodeMap.set(uuid, newNode);

      if (!parentUuid) {
        this.rootNodes.push(uuid);
      }

      if (node.slots) {
        Object.values(node.slots).forEach((slotChildren) => {
          slotChildren.forEach((child) => this.addNodeRecursively(child, uuid));
        });
      }
      notify();
    },

    selectNode(craftNode: CraftNode | null) {
      this.selectedUuid = craftNode?.uuid ?? null;
      notify();
    },

    dragNode(craftNode: CraftNode | null) {
      this.draggedNode = craftNode;
      notify();
    },

    removeNode(craftNode: CraftNode) {
      this.emancipateNode(craftNode);
      if (craftNode.uuid === this.selectedUuid) {
        this.selectedUuid = null;
      }

      const removeDescendants = (node: CraftNode) => {
        if (node.slots) {
          Object.values(node.slots).forEach((slotChildren) => {
            slotChildren.forEach((child) => {
              this.nodeMap.delete(child.uuid);
              delete this.nodeRefsRecord[child.uuid];
              removeDescendants(child);
            });
          });
        }
      };

      removeDescendants(craftNode);
      this.nodeMap.delete(craftNode.uuid);
      delete this.nodeRefsRecord[craftNode.uuid];

      if (!craftNode.parentUuid) {
        this.rootNodes = this.rootNodes.filter(
          (uuid) => uuid !== craftNode.uuid,
        );
      }
      notify();
    },

    emancipateNode(craftNode: CraftNode) {
      const parentUuid = craftNode.parentUuid;
      if (!parentUuid) return craftNode;

      const parent = this.nodeMap.get(parentUuid);
      if (parent && parent.slots) {
        Object.entries(parent.slots).forEach(([slotName, slotChildren]) => {
          parent.slots[slotName] = slotChildren.filter(
            (child) => child.uuid !== craftNode.uuid,
          );
        });
      }

      craftNode.parentUuid = null;
      if (this.nodeMap.get(craftNode.uuid) === craftNode) {
        this.nodeMap.delete(craftNode.uuid);
      }
      notify();
      return craftNode;
    },

    addNodeAndChildrenToMap(node: CraftNode) {
      this.nodeMap.set(node.uuid, node);
      if (node.slots) {
        Object.values(node.slots).forEach((slotChildren) => {
          slotChildren.forEach((child) => this.addNodeAndChildrenToMap(child));
        });
      }
      notify();
    },

    appendNodeTo(
      node: CraftNode,
      targetNode: CraftNode,
      slotName: string = "default",
    ) {
      if (!this.resolver) throw new Error("Resolver is not set.");

      const lookup: CraftNodeLookup = (uuid) => this.nodeMap.get(uuid);
      if (!craftNodeCanBeChildOf(lookup, node, targetNode, this.resolver)) {
        throw new Error(
          `${resolveNodeName(
            node,
          )} is not allowed to be a child of ${resolveNodeName(targetNode)}.`,
        );
      }

      node = this.emancipateNode(node);
      node.parentUuid = targetNode.uuid;

      const targetParent = this.nodeMap.get(targetNode.uuid);

      if (targetParent) {
        if (!targetParent.slots) {
          targetParent.slots = {};
        }
        if (!targetParent.slots[slotName]) {
          targetParent.slots[slotName] = [];
        }
        targetParent.slots[slotName].push(node);
        this.nodeMap.set(targetParent.uuid, targetParent);
      }

      this.addNodeAndChildrenToMap(node);
      notify();
    },

    prependNodeTo(
      node: CraftNode,
      targetNode: CraftNode,
      slotName: string = "default",
    ) {
      if (!this.resolver) throw new Error("Resolver is not set");

      const lookup: CraftNodeLookup = (uuid) => this.nodeMap.get(uuid);
      if (!craftNodeCanBeChildOf(lookup, node, targetNode, this.resolver)) {
        throw new Error(
          `${resolveNodeName(
            node,
          )} is not allowed to be a child of ${resolveNodeName(targetNode)}.`,
        );
      }

      node = this.emancipateNode(node);
      node.parentUuid = targetNode.uuid;

      const targetParent = this.nodeMap.get(targetNode.uuid);

      if (targetParent) {
        if (!targetParent.slots) {
          targetParent.slots = {};
        }
        if (!targetParent.slots[slotName]) {
          targetParent.slots[slotName] = [];
        }
        targetParent.slots[slotName].unshift(node);
        this.nodeMap.set(targetParent.uuid, targetParent);
      }

      this.addNodeAndChildrenToMap(node);
      notify();
    },

    insertNodeBefore(
      node: CraftNode,
      targetNode: CraftNode,
      slotName?: string,
    ) {
      if (!this.resolver) throw new Error("Resolver is not set");

      const lookup: CraftNodeLookup = (uuid) => this.nodeMap.get(uuid);
      if (!craftNodeCanBeSiblingOf(lookup, node, targetNode, this.resolver)) {
        throw new Error("Can not be the sibling of the target node.");
      }

      node = this.emancipateNode(node);

      const parentUuid = targetNode.parentUuid;

      if (!parentUuid) throw new Error("Target node has no parent.");

      const parent = this.nodeMap.get(parentUuid);

      if (parent && parent.slots) {
        const targetSlotName =
          slotName ||
          Object.keys(parent.slots).find((key) =>
            parent.slots[key].some((n) => n.uuid === targetNode.uuid),
          );

        if (targetSlotName && parent.slots[targetSlotName]) {
          const index = parent.slots[targetSlotName].findIndex(
            (n) => n.uuid === targetNode.uuid,
          );

          if (index !== -1) {
            parent.slots[targetSlotName].splice(index, 0, node);
            node.parentUuid = parentUuid;
            this.nodeMap.set(parent.uuid, parent);
            this.addNodeAndChildrenToMap(node);
          }
        }
      }
      notify();
    },

    insertNodeAfter(node: CraftNode, targetNode: CraftNode, slotName?: string) {
      if (!this.resolver) throw new Error("Resolver is not set");

      const lookup: CraftNodeLookup = (uuid) => this.nodeMap.get(uuid);
      if (!craftNodeCanBeSiblingOf(lookup, node, targetNode, this.resolver)) {
        throw new Error("Can not be the sibling of the target node.");
      }

      node = this.emancipateNode(node);

      const parentUuid = targetNode.parentUuid;

      if (!parentUuid) throw new Error("Target node has no parent.");

      const parent = this.nodeMap.get(parentUuid);

      if (parent && parent.slots) {
        const targetSlotName =
          slotName ||
          Object.keys(parent.slots).find((key) =>
            parent.slots[key].some((n) => n.uuid === targetNode.uuid),
          );

        if (targetSlotName && parent.slots[targetSlotName]) {
          const index = parent.slots[targetSlotName].findIndex(
            (n) => n.uuid === targetNode.uuid,
          );

          if (index !== -1) {
            parent.slots[targetSlotName].splice(index + 1, 0, node);
            node.parentUuid = parentUuid;
            this.nodeMap.set(parent.uuid, parent);
            this.addNodeAndChildrenToMap(node);
          }
        }
      }
      notify();
    },

    setEventsContext(context: Record<string, unknown>) {
      this.eventsContext = context;
      notify();
    },

    setNodeRuntimeProps(uuid: string, patch: Record<string, unknown>) {
      this.nodeRuntimeProps[uuid] = {
        ...(this.nodeRuntimeProps[uuid] || {}),
        ...patch,
      };
      notify();
    },

    get hasNodes() {
      return this.nodeMap.size > 0;
    },
    get selectedNode(): CraftNode | null {
      return this.selectedUuid
        ? this.nodeMap.get(this.selectedUuid) || null
        : null;
    },
    get selectedRef() {
      return this.selectedUuid ? this.nodeRefsRecord[this.selectedUuid] : null;
    },
    getRef(uuid: string) {
      return this.nodeRefsRecord[uuid];
    },
    get allNodes(): CraftNode[] {
      return Array.from(this.nodeMap.values());
    },
    get getDraggedNode() {
      return this.draggedNode;
    },
    get nodeTree(): CraftNode[] {
      const buildTree = (nodeUuid: string): CraftNode => {
        const node = this.nodeMap.get(nodeUuid);
        if (!node) {
          throw new Error(`Node with UUID ${nodeUuid} not found`);
        }

        if (node.link) {
          const { uuid, parentUuid, link, label } = node;
          return { uuid, parentUuid, link, label } as CraftNode;
        }

        const slots: Record<string, CraftNode[]> = {};
        if (node.slots) {
          Object.entries(node.slots).forEach(([slotName, slotChildren]) => {
            slots[slotName] = slotChildren.map((child) =>
              buildTree(child.uuid),
            );
          });
        }

        return {
          ...node,
          slots,
        };
      };

      return this.rootNodes.map((rootUuid) => buildTree(rootUuid));
    },

    /** Fires after any action changed the store. */
    subscribe,
  };

  // Wrap every action so its listeners run once, when the outermost action
  // ends — never on an intermediate state like a cleared or half-moved page.
  for (const key of Object.keys(store)) {
    const desc = Object.getOwnPropertyDescriptor(store, key);
    if (desc && typeof desc.value === "function" && key !== "subscribe") {
      const action = desc.value;
      (store as Record<string, unknown>)[key] = function (
        this: unknown,
        ...args: unknown[]
      ) {
        // A destructured action carries no `this`; fall back to the store so
        // `store.foo = fn` replacements still run through the same object.
        return batch(() => action.apply(this ?? store, args));
      };
    }
  }

  return store;
}

export type EditorStore<T = unknown, C = unknown> = ReturnType<
  typeof createEditorStore<T, C>
>;
