import { FormKitSchemaDefinition } from "@formkit/core";
import { defineStore } from "pinia";
import { v4 as uuidv4 } from "uuid";
import { markRaw } from "vue";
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
} from "@versa-stack/craft-core";
import CraftNodeResolver from "../lib/CraftNodeResolver";
import { convertSimpleTextNodeToRichText } from "../lib/richText";

export type EditorStoreInstanceType = ReturnType<typeof useEditor>;

export interface EditorState {
  nodeMap: Map<string, CraftNode>;
  rootNodes: string[];
  selectedUuid: string | null;
  draggedNode: CraftNode | null;
  enabled: boolean;
  nodeRefsRecord: Record<string, HTMLElement>;
  resolver: CraftNodeResolver<FormKitSchemaDefinition> | null;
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

export const useEditor = defineStore("editor", {
  state: (): EditorState => ({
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
  }),

  actions: {
    clear() {
      this.nodeMap.clear();
      this.rootNodes = [];
      this.selectedUuid = null;
      this.draggedNode = null;
      this.nodeRefsRecord = {};
      this.draggingDisabled = false;
    },

    enable() {
      this.enabled = true;
    },

    disable() {
      this.enabled = false;
    },

    disableDragging() {
      this.draggingDisabled = true;
    },
    enableDragging() {
      this.draggingDisabled = false;
    },

    setResolver(resolver: CraftNodeResolver<FormKitSchemaDefinition>) {
      this.resolver = resolver;
    },

    setLinkResolver(resolveLink: CraftLinkResolver | null) {
      this.linkResolver = resolveLink ? markRaw(resolveLink) : null;
    },

    async resolveLinkedNode(craftNode: CraftNode) {
      if (!craftNode.link || !this.linkResolver) return;
      const resolved = await this.linkResolver(craftNode.link).catch(() => null);
      this.linkedTrees[craftNode.uuid] = resolved ? markRaw(resolved) : null;
    },

    setNodeRef(craftNode: CraftNode, ref: HTMLElement) {
      this.nodeRefsRecord[craftNode.uuid] = ref;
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
    },

    setNodeData(uuid: string, data: CraftNodeDatasource | null) {
      this.nodeDataMap[uuid] = data;
    },

    updateNodeProps(nodeUuid: string, newProps: Record<string, unknown>) {
      const node = this.nodeMap.get(nodeUuid);
      if (node) {
        Object.assign(node.props, newProps);
      }
    },

    convertSimpleTextToRichText(nodeUuid: string): CraftNode | null {
      const node = this.nodeMap.get(nodeUuid);
      if (!node || node.link || node.componentName !== "CraftComponentSimpleText") return null;

      const converted = convertSimpleTextNodeToRichText(node);
      this.nodeMap.set(nodeUuid, converted);
      const parent = node.parentUuid ? this.nodeMap.get(node.parentUuid) : undefined;
      for (const children of Object.values(parent?.slots ?? {})) {
        const index = children.findIndex((child) => child.uuid === nodeUuid);
        if (index !== -1) children[index] = converted;
      }
      return converted;
    },

    updateNodeSlotsPropsPropsMap(
      nodeUuid: string,
      slotsPropsPropsMap: Record<string, Record<string, unknown>>,
    ) {
      const node = this.nodeMap.get(nodeUuid);
      if (node) {
        node.slotsPropsPropsMap = slotsPropsPropsMap;
      }
    },

    setNodes(nodes: CraftNode[]) {
      this.clear();
      this.rootNodes = [];

      const addNode = (node: CraftNode) => {
        if (node.link) {
          const { uuid, parentUuid, link, label } = node;
          this.nodeMap.set(uuid, { uuid, parentUuid, link, label, slots: {} } as CraftNode);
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
              this.nodeMap.get(node.uuid)!.slots[slotName].push(
                child.link ? this.nodeMap.get(child.uuid)! : child,
              );
            });
          });
        }
      };

      nodes.forEach(addNode);
    },

    addNodeRecursively(node: CraftNode, parentUuid: string | null = null) {
      const uuid = node.uuid || uuidv4();
      const newNode = { ...node, uuid, parentUuid };
      this.nodeMap.set(uuid, markRaw(newNode));

      if (!parentUuid) {
        this.rootNodes.push(uuid);
      }

      if (node.slots) {
        Object.values(node.slots).forEach((slotChildren) => {
          slotChildren.forEach((child) => this.addNodeRecursively(child, uuid));
        });
      }
    },

    selectNode(craftNode: CraftNode | null) {
      this.selectedUuid = craftNode?.uuid ?? null;
    },

    dragNode(craftNode: CraftNode | null) {
      this.draggedNode = craftNode;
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
      return craftNode;
    },

    addNodeAndChildrenToMap(node: CraftNode) {
      this.nodeMap.set(node.uuid, node);
      if (node.slots) {
        Object.values(node.slots).forEach((slotChildren) => {
          slotChildren.forEach((child) => this.addNodeAndChildrenToMap(child));
        });
      }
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
    },

    setEventsContext(context: Record<string, unknown>) {
      this.eventsContext = context;
    },

    setNodeRuntimeProps(uuid: string, patch: Record<string, unknown>) {
      this.nodeRuntimeProps[uuid] = { ...(this.nodeRuntimeProps[uuid] || {}), ...patch };
    },
  },

  getters: {
    hasNodes: (state) => state.nodeMap.size > 0,
    selectedNode: (state): CraftNode | null => {
      return state.selectedUuid
        ? state.nodeMap.get(state.selectedUuid) || null
        : null;
    },
    selectedRef: (state) =>
      state.selectedUuid ? state.nodeRefsRecord[state.selectedUuid] : null,
    getRef: (state) => (uuid: string) => state.nodeRefsRecord[uuid],
    allNodes: (state): CraftNode[] => {
      return Array.from(state.nodeMap.values());
    },
    getDraggedNode: (state) => state.draggedNode,
    nodeTree: (state): CraftNode[] => {
      const buildTree = (nodeUuid: string): CraftNode => {
        const node = state.nodeMap.get(nodeUuid);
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

      return state.rootNodes.map((rootUuid) => buildTree(rootUuid));
    },
  },
});
