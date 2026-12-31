<template>
  <li
    class="v-craft-node-layer"
    :class="{
      'v-craft-node-layer-selected': isSelected,
    }"
    role="treeitem"
    :aria-selected="isSelected"
    tabindex="0"
    @click.prevent.stop="emit('layer-click', craftNode)"
    @keydown="handleKeydown"
  >
    <div class="v-craft-component-layer-face">
      <div class="v-craft-component-name">
        {{ componentName }}
      </div>
      <button
        type="button"
        class="v-craft-component-icon"
        @click.prevent.stop="iconClick"
      >
        {{ isVisible ? "hide" : "show" }}
      </button>
    </div>
    <ul
      v-if="craftNode.slots && Object.keys(craftNode.slots).length > 0"
      class="v-craft-node-layers nested-layers"
      role="group"
    >
      <template
        v-for="(slotChildren, slotName) in craftNode.slots"
        :key="slotName"
      >
        <CraftEditorPanelNodeLayer
          v-for="(n, index) in slotChildren"
          :key="`${slotName}-${index}`"
          :craft-node="n"
          :visible="isVisible"
          @layer-click="(node) => emit('layer-click', node)"
        />
      </template>
    </ul>
  </li>
</template>
<script
  lang="ts"
  setup
  generic="T extends FormKitSchemaDefinition = FormKitSchemaDefinition"
>
import { computed, toRefs } from "vue";
import { CraftNode, resolveNodeName } from "../lib/craftNode";
import { useEditor } from "../store/editor";
import CraftEditorPanelNodeLayer from "./CraftEditorPanelNodeLayer.vue";
import { FormKitSchemaDefinition } from "@formkit/core";

const props = withDefaults(
  defineProps<{
    craftNode: CraftNode;
    visible?: boolean;
  }>(),
  {
    visible: true,
  },
);

const { craftNode, visible } = toRefs(props);

const isVisible = computed(
  () =>
    visible.value &&
    (craftNode.value.visible === undefined || craftNode.value.visible),
);

const emit = defineEmits(["layer-click"]);
const editor = useEditor();
const { selectedNode } = toRefs(editor);

const componentName = computed(() => resolveNodeName(craftNode.value));
const isSelected = computed(
  () => selectedNode?.value?.uuid === craftNode.value.uuid,
);

const iconClick = () => {
  editor.toggleNodeVisibility(craftNode.value);
};

const siblingsOf = (node: CraftNode): CraftNode[] => {
  const parent = node.parentUuid
    ? editor.nodeMap.get(node.parentUuid)
    : null;
  return (
    Object.values(parent?.slots || {}).find((slotChildren) =>
      slotChildren.some((child) => child.uuid === node.uuid),
    ) ?? []
  );
};

const handleKeydown = (e: KeyboardEvent) => {
  if (e.target !== e.currentTarget) {
    return;
  }

  const node = craftNode.value;
  if (e.key === "Enter" || e.key === " ") {
    e.preventDefault();
    emit("layer-click", node);
    return;
  }
  if (e.key === "Delete" || e.key === "Backspace") {
    e.preventDefault();
    editor.removeNode(node);
    return;
  }
  if (e.key !== "ArrowUp" && e.key !== "ArrowDown") {
    return;
  }

  e.preventDefault();
  const siblings = siblingsOf(node);
  const index = siblings.findIndex((child) => child.uuid === node.uuid);
  const neighbour = siblings[e.key === "ArrowUp" ? index - 1 : index + 1];
  if (!neighbour) {
    return;
  }

  if (e.key === "ArrowUp") {
    editor.insertNodeBefore(node, neighbour);
  } else {
    editor.insertNodeAfter(node, neighbour);
  }
};
</script>

<style lang="scss" scoped>
.v-craft-node-layer {
  padding: 5px 0;
  border-bottom: 1px solid var(--v-craft-gray-dark);
  list-style-type: none;

  &.v-craft-node-layer-selected {
    & > .v-craft-component-layer-face {
      background-color: var(--v-craft-blue-lighter-5);

      &:hover {
        background-color: var(--v-craft-blue-lighter-15);
      }
    }
  }

  :deep(.v-craft-component-layer-face) {
    display: flex;
    align-items: center;
    padding: 2px 5px;
    background-color: var(--v-craft-gray-medium);
    border-radius: 3px;
    transition: background-color 0.2s ease;
    position: relative;

    &::before {
      position: absolute;
      background-color: var(--v-craft-gray-medium);
      width: 0.5em;
      height: 1px;
      top: 50%;
      left: -0.5em;
      content: " ";
    }

    &:hover {
      background-color: var(--v-craft-gray-medium-lighter-15);
    }
  }

  :deep(.v-craft-component-name) {
    flex-grow: 1;
    font-size: 12px;
    cursor: pointer;
  }

  :deep(.v-craft-component-icon) {
    font-size: 12px;
    cursor: pointer;
    margin-left: 5px;
    transition: color 0.2s ease;
    &:hover {
      color: var(--v-craft-blue);
    }
    border: none;
    padding: 0.12em;
  }

  :deep(.nested-layers) {
    margin-left: 15px;
    border-left: 1px solid var(--v-craft-gray-medium);
    padding-left: 5px;
  }
}
</style>
