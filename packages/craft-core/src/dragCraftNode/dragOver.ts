import {
  craftNodeCanBeChildOf,
  craftNodeCanBeSiblingOf,
  craftNodeIsCanvas,
  CraftNodeLookup,
} from "../craftNode";
import { DragCraftNodeContext } from "./drop";
import { mouseOnEdge, mouseOnLeftHalf, mouseOnTopHalf } from "./mouse";

const handleElementDragOver = <T = unknown, C = unknown>(
  e: MouseEvent,
  el: HTMLElement,
  lookup: CraftNodeLookup,
  { editor, indicator, craftNode, resolver }: DragCraftNodeContext<T, C>
) => {
  if (!editor.draggedNode) {
    return;
  }

  indicator.setIsForbidden(!craftNodeCanBeSiblingOf(lookup, editor.draggedNode, craftNode.value, resolver));

  if (mouseOnLeftHalf(e, el)) {
    indicator.pointBefore(el);
    return;
  }

  indicator.pointAfter(el);
};

const handleCanvasDragOver = <T = unknown, C = unknown>(
  e: MouseEvent,
  el: HTMLElement,
  lookup: CraftNodeLookup,
  { editor, indicator, craftNode, resolver }: DragCraftNodeContext<T, C>
) => {
  if (!editor.draggedNode) return;

  const target = e.target as HTMLElement;
  const slotPlaceholder = target.closest('.v-craft-drop-text');

  if (slotPlaceholder) {
    const cannotBeChild = !craftNodeCanBeChildOf(lookup, editor.draggedNode, craftNode.value, resolver);
    indicator.setIsForbidden(cannotBeChild);
    indicator.pointInside(slotPlaceholder as HTMLElement);
    return;
  }
  if (mouseOnEdge(e, el)) {
    handleElementDragOver(e, el, lookup, { editor, indicator, craftNode, resolver });
    return;
  }

  const cannotBeChild = !craftNodeCanBeChildOf(lookup, editor.draggedNode, craftNode.value, resolver);
  indicator.setIsForbidden(cannotBeChild);
  if (mouseOnTopHalf(e, el)) {
    indicator.pointInsideTop(el);
    return;
  }

  indicator.pointInside(el);
};

export const handleDragOver = <T = unknown, C = unknown>(
  e: MouseEvent,
  el: HTMLElement,
  context: DragCraftNodeContext<T, C>
) => {
  const lookup: CraftNodeLookup = (uuid) => context.editor.nodeMap.get(uuid);
  if (craftNodeIsCanvas(context.craftNode.value)) {
    handleCanvasDragOver<T, C>(e, el, lookup, context);
    return;
  }
  handleElementDragOver<T, C>(e, el, lookup, context);
};

export default handleDragOver;
