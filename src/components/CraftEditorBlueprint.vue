<template>
  <div
    :draggable="true"
    role="button"
    tabindex="0"
    @dragstart.stop="handleDragStart"
    @dragend="handleDragEnd"
    @keydown.enter.prevent="handleKeyAdd"
    @keydown.space.prevent="handleKeyAdd"
  >
    <slot />
  </div>
</template>
<script lang="ts" setup generic="T extends FormKitSchemaDefinition">
import type { FormKitSchemaDefinition } from '@formkit/core';
import { ComputedRef, inject } from "vue";
import {
  buildCraftNodeTree,
  CraftNode,
  craftNodeIsCanvas,
  initializeSlotsFromResolver,
} from "../lib/craftNode";
import CraftNodeResolver from "../lib/CraftNodeResolver";
import type { Blueprint } from "../lib/model";
import { useEditor } from "../store/editor";

const editor = useEditor();
const resolver = inject<ComputedRef<CraftNodeResolver<T>>>("resolver");

defineOptions({
  name: "CraftEditorBlueprint",
});

const props = defineProps<{
  craftNode: Blueprint | CraftNode;
}>();

const handleDragStart = (_e: MouseEvent) => {
  console.log('CraftEditorBlueprint - dragging node:', props.craftNode);
  console.log('CraftEditorBlueprint - node.componentName:', props.craftNode.componentName);
  console.log('CraftEditorBlueprint - node.props:', props.craftNode.props);
  // A blueprint has no uuid yet; the drop turns it into a real node.
  editor.dragNode(props.craftNode as CraftNode);
};

const handleDragEnd = (e: MouseEvent) => {
  e.stopPropagation();

  editor.dragNode(null);
};

const selectedCanvas = (): CraftNode | null => {
  let node: CraftNode | null = editor.selectedNode;
  while (node) {
    if (craftNodeIsCanvas(node)) {
      return node;
    }
    node = node.parentUuid
      ? (editor.nodeMap.get(node.parentUuid) ?? null)
      : null;
  }

  return (
    [...editor.nodeMap.values()].find((n) => craftNodeIsCanvas(n)) ?? null
  );
};

const handleKeyAdd = () => {
  const target = selectedCanvas();
  if (!target || !resolver?.value) {
    return;
  }

  const node = initializeSlotsFromResolver(
    buildCraftNodeTree(JSON.parse(JSON.stringify(props.craftNode))),
    resolver.value,
  );
  const slotNames = Object.keys(target.slots || {});
  editor.appendNodeTo(node, target, slotNames[0] ?? "default");
  editor.selectNode(node);
};
</script>
