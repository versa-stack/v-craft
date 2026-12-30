import { FormKitSchemaDefinition } from "@formkit/core";
import {
  craftNodeCanBeChildOf as coreCraftNodeCanBeChildOf,
  craftNodeCanBeSiblingOf as coreCraftNodeCanBeSiblingOf,
  craftNodeInCanvas as coreCraftNodeInCanvas,
  craftNodeInLink as coreCraftNodeInLink,
  craftNodeIsAncestorOf as coreCraftNodeIsAncestorOf,
  craftNodeIsDraggable as coreCraftNodeIsDraggable,
  type CraftNode,
  type CraftNodeLookup,
} from "@versa-stack/craft-core";
import type CraftNodeResolver from "./CraftNodeResolver";
import { useEditor } from "../store/editor";

export type {
  CraftLinkResolver,
  CraftNode,
  CraftNodeDatasource,
  CraftNodeLink,
  CraftNodeLookup,
  CraftNodeRules,
} from "@versa-stack/craft-core";
export {
  buildCraftNodeTree,
  craftNodeIsCanvas,
  initializeSlotsFromResolver,
  isVisible,
  itemsDatasource,
  resolveNodeName,
} from "@versa-stack/craft-core";

const lookup: CraftNodeLookup = (uuid) => useEditor().nodeMap.get(uuid);

export const craftNodeInLink = (craftNode: CraftNode) =>
  coreCraftNodeInLink(lookup, craftNode);

export const craftNodeInCanvas = (craftNode: CraftNode) =>
  coreCraftNodeInCanvas(lookup, craftNode);

export const craftNodeIsDraggable = (craftNode: CraftNode) =>
  coreCraftNodeIsDraggable(lookup, craftNode);

export const craftNodeIsAncestorOf = (
  craftNode: CraftNode,
  descendant: CraftNode,
) => coreCraftNodeIsAncestorOf(lookup, craftNode, descendant);

export const craftNodeCanBeChildOf = <
  T extends FormKitSchemaDefinition = FormKitSchemaDefinition,
>(
  craftNode: CraftNode,
  targetNode: CraftNode,
  resolver: CraftNodeResolver<T>,
) => coreCraftNodeCanBeChildOf(lookup, craftNode, targetNode, resolver);

export const craftNodeCanBeSiblingOf = <
  T extends FormKitSchemaDefinition = FormKitSchemaDefinition,
>(
  craftNode: CraftNode,
  targetNode: CraftNode,
  resolver: CraftNodeResolver<T>,
) => coreCraftNodeCanBeSiblingOf(lookup, craftNode, targetNode, resolver);

