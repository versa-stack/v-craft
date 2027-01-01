import { readMatches } from "./readPath";
import { v4 as uuidv4 } from "uuid";
import CraftNodeResolver from "./CraftNodeResolver";

export type CraftNodeRules = {
  canMoveIn?: <T = unknown, C = unknown>(
    craftNode: CraftNode,
    targetNode: CraftNode,
    resolver: CraftNodeResolver<T, C>,
  ) => boolean;
  canMoveOut?: <T = unknown, C = unknown>(
    craftNode: CraftNode,
    targetNode: CraftNode,
    resolver: CraftNodeResolver<T, C>,
  ) => boolean;
  canDrag?: (craftNode: CraftNode) => boolean;
  canMoveInto?: <T = unknown, C = unknown>(
    craftNode: CraftNode,
    targetNode: CraftNode,
    resolver: CraftNodeResolver<T, C>,
  ) => boolean;
};

export type CraftNode = {
  slots: Record<string, CraftNode[]>;
  /**
   * bucket -> { targetPropPath: mapping }. `mapping` is opaque to v-craft: a
   * bare string is resolved as a path (`readPath`) by default, anything else is only
   * meaningful if the app's `CraftNodeResolver` registers
   * `onResolvePropertyValue` to interpret it (see CraftNodeResolver.ts).
   */
  slotsPropsPropsMap?: Record<string, Record<string, unknown>>;
  componentName: string;
  parentUuid?: string | null;
  props: any;
  rules?: CraftNodeRules;
  uuid: string;
  visible?: boolean;
  /** Declarative interactions; v-craft binds each `on` event and hands it to the host dispatch. */
  interactions?: { on: string; [key: string]: unknown }[];
  label?: string;
  /** A linked instance: renders the resolved subtree of `node` on `page`, read-only, and serializes as the link alone. */
  link?: CraftNodeLink;
  /**
   * Path into the enclosing data item (`context.data`): the node's children
   * repeat once per entry, as for a list datasource. A list inside a list item,
   * e.g. a facet's values. A datasource in `nodeDataMap` takes precedence.
   */
  dataItems?: string;
};

export type CraftNodeLink = { page: string; node: string };

export type CraftLinkResolver = (link: CraftNodeLink) => Promise<CraftNode | null>;

/** The page's node index: turns a `parentUuid` into the parent node. */
export type CraftNodeLookup = (uuid: string) => CraftNode | undefined;

export const craftNodeInLink = (
  lookup: CraftNodeLookup,
  craftNode: CraftNode,
) => {
  let node: CraftNode | undefined = craftNode;
  while (node) {
    if (node.link) return true;
    node = node.parentUuid ? lookup(node.parentUuid) : undefined;
  }
  return false;
};

export type CraftNodeDatasource = {
  item?: Record<string, any>;
  list?: Record<string, any>[];
  type: "single" | "list";
  slotName?: string;
};

/** The list datasource a node's {@link CraftNode.dataItems} selects from `item`. */
export const itemsDatasource = (
  craftNode: CraftNode,
  item: unknown,
): CraftNodeDatasource | undefined => {
  if (!craftNode.dataItems || item == null) return undefined;
  const matches = readMatches(craftNode.dataItems, item);
  // One match that is a list gives its entries.
  const found = matches.length > 1 ? matches : matches[0];
  return { type: "list", list: Array.isArray(found) ? found : found == null ? [] : [found] };
};

export const isVisible = (craftNode: CraftNode) =>
  craftNode.visible === undefined || craftNode.visible;

export const craftNodeInCanvas = (
  lookup: CraftNodeLookup,
  craftNode: CraftNode,
) => {
  let node = craftNode;

  while (node.parentUuid) {
    node = lookup(node.parentUuid) as CraftNode;
    if (craftNodeIsCanvas(node)) {
      return true;
    }
  }

  return false;
};

export const craftNodeIsDraggable = (
  lookup: CraftNodeLookup,
  craftNode: CraftNode,
) => {
  if (!craftNodeInCanvas(lookup, craftNode)) {
    return false;
  }

  if (craftNode.rules?.canDrag) {
    return craftNode.rules.canDrag(craftNode);
  }

  return true;
};

export const craftNodeIsAncestorOf = (
  lookup: CraftNodeLookup,
  craftNode: CraftNode,
  descendant: CraftNode,
) => {
  let currentNode = descendant;

  while (currentNode?.parentUuid) {
    if (currentNode.parentUuid === craftNode.uuid) {
      return true;
    }
    currentNode = lookup(currentNode.parentUuid) as CraftNode;
  }

  return false;
};

export const resolveNodeName = (craftNode: CraftNode) => {
  if (craftNode.componentName === "CraftCanvas") {
    return craftNode.props.componentName;
  }

  return craftNode.componentName;
};

export const craftNodeCanBeChildOf = <T = unknown, C = unknown>(
  lookup: CraftNodeLookup,
  craftNode: CraftNode,
  targetNode: CraftNode,
  resolver: CraftNodeResolver<T, C>,
) => {
  if (!craftNodeIsCanvas(targetNode) || craftNodeInLink(lookup, targetNode)) {
    return false;
  }

  if (craftNode.uuid === targetNode.uuid) {
    return false;
  }

  const resolvedTargetNode = resolver.resolve(resolveNodeName(targetNode));
  const resolvedSource = resolver.resolve(resolveNodeName(craftNode));

  const targetNodeRules = resolvedTargetNode?.rules || {};
  const sourceNodeRules = resolvedSource?.rules || {};

  if (craftNode.parentUuid) {
    const parent = lookup(craftNode.parentUuid) as CraftNode;

    const rules = resolver.resolve(resolveNodeName(parent))?.rules || {};
    if (
      rules.canMoveOut &&
      !rules.canMoveOut(craftNode, targetNode, resolver)
    ) {
      return;
    }
  }

  if (
    sourceNodeRules.canMoveInto &&
    !sourceNodeRules.canMoveInto(craftNode, targetNode, resolver)
  ) {
    return false;
  }

  if (craftNodeIsAncestorOf(lookup, craftNode, targetNode)) {
    return false;
  }

  if (
    targetNodeRules.canMoveIn &&
    !targetNodeRules.canMoveIn(craftNode, targetNode, resolver)
  ) {
    return false;
  }

  return true;
};

export const craftNodeIsCanvas = (craftNode: CraftNode) => {
  return craftNode.componentName === "CraftCanvas";
};

export const craftNodeCanBeSiblingOf = <T = unknown, C = unknown>(
  lookup: CraftNodeLookup,
  craftNode: CraftNode,
  targetNode: CraftNode,
  resolver: CraftNodeResolver<T, C>,
) => {
  if (targetNode.uuid === craftNode.uuid) {
    return false;
  }

  if (!targetNode.parentUuid) {
    return false;
  }

  return craftNodeCanBeChildOf(
    lookup,
    craftNode,
    lookup(targetNode.parentUuid) as CraftNode,
    resolver,
  );
};

/** Nodes nested deeper are left out. */
export const MAX_NODE_DEPTH = 128;

/** The nodes one page holds or renders; the rest is left out. */
export const MAX_PAGE_NODES = 20_000;

/** What is left of the nodes one render of a page may produce. */
export type CraftNodeBudget = {
  /** Takes up to `count` nodes and returns how many were granted. */
  take: (count?: number) => number;
};

/** A renderer makes one for each page render and takes every node it renders from it. */
export const createNodeBudget = (limit = MAX_PAGE_NODES): CraftNodeBudget => {
  let left = limit;
  let told = false;
  return {
    take: (count = 1) => {
      const granted = Math.min(count, left);
      left -= granted;
      if (granted < count && !told) {
        told = true;
        console.error(`The page has more than ${limit} nodes; the rest was left out.`);
      }
      return granted;
    },
  };
};

/**
 * Fills in missing ids and parent links. A child that is no node, contains
 * itself or is nested too deep is left out; the rest of the page stays.
 */
export const buildCraftNodeTree = (craftNode: CraftNode): CraftNode => {
  const above = new Set<CraftNode>();
  const budget = createNodeBudget();
  budget.take();
  const build = (node: CraftNode) => {
    if (!node.uuid) {
      node.uuid = uuidv4();
    }
    if (!node.slots) return;

    above.add(node);
    Object.entries(node.slots).forEach(([name, children]) => {
      node.slots[name] = (Array.isArray(children) ? children : []).filter((child) => {
        if (!child || typeof child !== "object" || above.has(child) || above.size >= MAX_NODE_DEPTH || !budget.take()) {
          console.error(`A child of node "${node.uuid}" was left out of slot "${name}".`);
          return false;
        }
        child.parentUuid = node.uuid;
        build(child);
        return true;
      });
    });
    above.delete(node);
  };
  build(craftNode);

  return craftNode;
};

/**
 * The links open above a linked node, with `link` added; null if `link` leads
 * back to one of them, so a renderer must not follow it.
 */
export const enterLink = (link: CraftNodeLink, above: ReadonlySet<string> = new Set()): Set<string> | null => {
  const key = JSON.stringify([link.page, link.node]);
  return above.has(key) || above.size >= MAX_NODE_DEPTH ? null : new Set(above).add(key);
};

export const initializeSlotsFromResolver = <T = unknown, C = unknown>(
  node: CraftNode,
  resolver: CraftNodeResolver<T, C>,
): CraftNode => {
  if (!node.slots || Object.keys(node.slots).length === 0) {
    const resolved = resolver.resolveNode?.(node);
    const resolverSlots = resolved?.slots;
    if (resolverSlots && resolverSlots.length > 0) {
      node.slots = {};
      resolverSlots.forEach((slotName: string) => {
        node.slots[slotName] = [];
      });
    } else {
      node.slots = { default: [] };
    }
  }
  return node;
};
