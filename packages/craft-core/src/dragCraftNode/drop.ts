import {
  buildCraftNodeTree,
  CraftNode,
  craftNodeCanBeChildOf,
  craftNodeCanBeSiblingOf,
  craftNodeIsCanvas,
  CraftNodeLookup,
  initializeSlotsFromResolver,
} from "../craftNode";
import CraftNodeResolver from "../CraftNodeResolver";
import { mouseOnEdge, mouseOnLeftHalf, mouseOnTopHalf } from "./mouse";

/** The editor-store surface the drop logic needs; any framework store satisfies it. */
export type DragEditorContext = {
  nodeMap: Map<string, CraftNode>;
  draggedNode: CraftNode | null;
  appendNodeTo(node: CraftNode, targetNode: CraftNode, slotName?: string): void;
  prependNodeTo(node: CraftNode, targetNode: CraftNode, slotName?: string): void;
  insertNodeBefore(node: CraftNode, targetNode: CraftNode, slotName?: string): void;
  insertNodeAfter(node: CraftNode, targetNode: CraftNode, slotName?: string): void;
};

/** The drop-indicator surface the drag logic needs; any framework store satisfies it. */
export type DragIndicatorContext = {
  setIsForbidden(isForbidden: boolean): void;
  pointBefore(element: HTMLElement): void;
  pointAfter(element: HTMLElement): void;
  pointInside(element: HTMLElement): void;
  pointInsideTop(element: HTMLElement): void;
};

export type DragCraftNodeContext<T = unknown, C = unknown> = {
  editor: DragEditorContext;
  indicator: DragIndicatorContext;
  craftNode: { value: CraftNode };
  resolver: CraftNodeResolver<T, C>;
};

const handleElementDrop = <T = unknown, C = unknown>(
  e: MouseEvent,
  el: HTMLElement,
  draggedNode: CraftNode,
  lookup: CraftNodeLookup,
  context: DragCraftNodeContext<T, C>,
) => {
  if (
    !craftNodeCanBeSiblingOf(
      lookup,
      draggedNode,
      context.craftNode.value,
      context.resolver,
    )
  ) {
    return context.craftNode.value;
  }

  const parent = context.craftNode.value.parentUuid
    ? context.editor.nodeMap.get(context.craftNode.value.parentUuid)
    : null;
  if (!parent) {
    return context.craftNode.value;
  }

  const sibling = Object.values(parent.slots || {})
    .flat()
    .find((c) => c.uuid === context.craftNode.value.uuid);
  if (!sibling) {
    return context.craftNode.value;
  }

  if (sibling.uuid === draggedNode.uuid) {
    return context.craftNode.value;
  }

  if (mouseOnLeftHalf(e, el)) {
    context.editor.insertNodeBefore(draggedNode, sibling);
  } else {
    context.editor.insertNodeAfter(draggedNode, sibling);
  }

  return context.craftNode.value;
};

const handleCanvasDrop = <T = unknown, C = unknown>(
  e: MouseEvent,
  el: HTMLElement,
  draggedNode: CraftNode,
  lookup: CraftNodeLookup,
  context: DragCraftNodeContext<T, C>,
) => {
  const { editor } = context;
  const target = e.target as HTMLElement;
  const targetNode = editor.nodeMap.get(target.id);
  if (targetNode && craftNodeIsCanvas(targetNode)) {
    handleCanvasDrop(e, el, draggedNode, lookup, {
      ...context,
      craftNode: { value: targetNode },
    });
    return context.craftNode.value;
  }
  const slotPlaceholder = target.closest(".v-craft-drop-text");
  let slotName = "default";

  if (slotPlaceholder) {
    const slotNameAttr = slotPlaceholder.getAttribute("data-slot-name");
    if (slotNameAttr) {
      slotName = slotNameAttr;
    }
  } else {
    if (mouseOnEdge(e, el)) {
      return handleElementDrop(e, el, draggedNode, lookup, context);
    }

    const targetSlots = context.craftNode.value.slots || {};
    const slotNames = Object.keys(targetSlots);
    slotName = slotNames.length > 0 ? slotNames[0] : "default";
  }

  if (
    !craftNodeCanBeChildOf(
      lookup,
      draggedNode,
      context.craftNode.value,
      context.resolver,
    )
  ) {
    return context.craftNode.value;
  }

  if (mouseOnTopHalf(e, el)) {
    context.editor.prependNodeTo(
      draggedNode,
      context.craftNode.value,
      slotName,
    );
  } else {
    context.editor.appendNodeTo(draggedNode, context.craftNode.value, slotName);
  }

  return context.craftNode.value;
};

export const handleDrop = <T = unknown, C = unknown>(
  e: MouseEvent,
  el: HTMLElement,
  context: DragCraftNodeContext<T, C>,
) => {
  const { editor } = context;
  const lookup: CraftNodeLookup = (uuid) => editor.nodeMap.get(uuid);
  if (!editor.draggedNode) {
    return context.craftNode.value;
  }

  const nodeCopy = (() => {
    let copy: CraftNode;
    if (editor.draggedNode?.uuid) {
      copy = JSON.parse(JSON.stringify(editor.draggedNode));
    } else {
      copy = buildCraftNodeTree(
        JSON.parse(JSON.stringify(editor.draggedNode)),
      );
    }
    return initializeSlotsFromResolver(copy, context.resolver);
  })();

  return craftNodeIsCanvas(context.craftNode.value)
    ? handleCanvasDrop(e, el, nodeCopy, lookup, context)
    : handleElementDrop(e, el, nodeCopy, lookup, context);
};

export default handleDrop;
