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
import type { EditorStoreInstanceType } from "../store/editor";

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

/**
 * The lookup the caller's own store serves. `useEditor()` cannot pick the
 * right store outside a component's setup or render — event handlers, timers
 * and plain scripts must say which store they run in.
 */
const lookupFor = (editor: EditorStoreInstanceType): CraftNodeLookup =>
  (uuid) => editor.nodeMap.get(uuid);

export const craftNodeInLink = (
  editor: EditorStoreInstanceType,
  craftNode: CraftNode,
) => coreCraftNodeInLink(lookupFor(editor), craftNode);

export const craftNodeInCanvas = (
  editor: EditorStoreInstanceType,
  craftNode: CraftNode,
) => coreCraftNodeInCanvas(lookupFor(editor), craftNode);

export const craftNodeIsDraggable = (
  editor: EditorStoreInstanceType,
  craftNode: CraftNode,
) => coreCraftNodeIsDraggable(lookupFor(editor), craftNode);

export const craftNodeIsAncestorOf = (
  editor: EditorStoreInstanceType,
  craftNode: CraftNode,
  descendant: CraftNode,
) => coreCraftNodeIsAncestorOf(lookupFor(editor), craftNode, descendant);

export const craftNodeCanBeChildOf = <
  T extends FormKitSchemaDefinition = FormKitSchemaDefinition,
>(
  editor: EditorStoreInstanceType,
  craftNode: CraftNode,
  targetNode: CraftNode,
  resolver: CraftNodeResolver<T>,
) => coreCraftNodeCanBeChildOf(lookupFor(editor), craftNode, targetNode, resolver);

export const craftNodeCanBeSiblingOf = <
  T extends FormKitSchemaDefinition = FormKitSchemaDefinition,
>(
  editor: EditorStoreInstanceType,
  craftNode: CraftNode,
  targetNode: CraftNode,
  resolver: CraftNodeResolver<T>,
) =>
  coreCraftNodeCanBeSiblingOf(lookupFor(editor), craftNode, targetNode, resolver);
