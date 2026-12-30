<template>
  <slot
    name="panel-content"
    :selected-node="selectedNode"
    :node-name="nodeName"
    :handle-props-update="handlePropsUpdate"
    :schema="schema"
    :events-schema="eventsSchema"
    :available-props="availableProps"
    :handle-slots-props-props-map-update="handleSlotsPropsPropsMapUpdate"
    :node-data="nodeData"
    :handle-node-data-update="handleNodeDataUpdate"
    :can-convert-to-rich-text="canConvertToRichText"
    :convert-to-rich-text="convertToRichText"
    :deleteable="deleteable"
    :remove-node="removeNode"
  >
    <div
      ref="panel"
      class="v-craft-panel v-craft-settings-panel"
      @click.prevent.stop="() => false"
    >
      <h3 class="v-craft-title">
        component inspector
      </h3>
      <span class="text-sm">{{ selectedNode?.uuid }}</span>
      <div v-if="!selectedNode">
        <p>select a component to inspect</p>
      </div>
      <div
        class="v-craft-properties"
        :class="{ 'v-craft-visible': selectedNode }"
      >
        <h4>{{ nodeName }}</h4>
        <div
          v-if="schema"
          class="v-craft-settings"
        >
          <CraftEditorPanelNodeSettings
            :craft-node="selectedNode"
            :schema="schema"
            @update:props="handlePropsUpdate"
          />
        </div>
        <div
          v-if="selectedNode && !selectedNode.link"
          class="v-craft-settings"
        >
          <CraftEditorPanelNodeSlotPropsSettings
            :craft-node="selectedNode"
            :available-props="availableProps"
            @update:slots-props-props-map="handleSlotsPropsPropsMapUpdate"
          />
        </div>
        <div
          v-if="selectedNode && !selectedNode.link"
          class="v-craft-settings"
        >
          <CraftEditorPanelNodeDataSourceSettings
            :craft-node="selectedNode"
            :node-data="nodeData"
            @update:node-data="handleNodeDataUpdate"
          />
        </div>
        <div
          class="v-craft-actions"
          data-type="button"
        >
          <button
            v-if="canConvertToRichText"
            class="formkit-input"
            type="button"
            @click="convertToRichText"
          >
            Convert to rich text
          </button>
          <button
            v-if="deleteable"
            class="formkit-input v-craft-delete"
            @click.prevent="removeNode"
          >
            Delete
          </button>
        </div>
      </div>
    </div>
  </slot>
</template>

<script lang="ts" setup generic="T extends FormKitSchemaDefinition = FormKitSchemaDefinition">
import { storeToRefs } from "pinia";
import { computed, inject, type ComputedRef } from "vue";
import CoreResolver from "../lib/CraftNodeResolver";
import type { CraftNodeDatasource } from "../lib/craftNode";
import { extractSchemaFieldNames } from "../lib/extractSchemaFieldNames";
import { useEditor } from "../store/editor";
import type { FormKitSchemaDefinition } from '@formkit/core';

const editor = useEditor();
const { selectedNode, nodeDataMap } = storeToRefs(editor);
const resolver = inject<ComputedRef<CoreResolver<T>>>("resolver");

const schema = computed(() => {
  if (!selectedNode.value || !resolver?.value || selectedNode.value.link) {
    return [];
  }
  return resolver.value.getSchema(selectedNode.value);
});
const eventsSchema = computed(() => {
  if (!selectedNode.value || !resolver?.value) {
    return [];
  }
  return resolver.value.getEventsSchema(selectedNode.value);
});

const availableProps = computed(() => extractSchemaFieldNames(schema.value));

const canConvertToRichText = computed(() =>
  selectedNode.value?.componentName === "CraftComponentSimpleText" && !selectedNode.value.link
);

const convertToRichText = () => {
  if (canConvertToRichText.value && selectedNode.value) {
    editor.convertSimpleTextToRichText(selectedNode.value.uuid);
  }
};

const deleteable = computed(
  () => selectedNode.value && selectedNode.value.parentUuid
);

const removeNode = () => {
  if (selectedNode.value) {
    editor.removeNode(selectedNode.value);
  }
};

const nodeName = computed(() =>
  selectedNode.value
    ? `${
        resolver?.value?.resolveNode(selectedNode.value)?.componentName ||
        "Unknown"
      }`
    : ""
);

const handlePropsUpdate = (newProps: Record<string, unknown>) => {
  if (selectedNode.value && newProps) {
    editor.updateNodeProps(selectedNode.value.uuid, newProps);
  }
};

const handleSlotsPropsPropsMapUpdate = (
  slotsPropsPropsMap: Record<string, Record<string, unknown>>,
) => {
  if (selectedNode.value) {
    editor.updateNodeSlotsPropsPropsMap(
      selectedNode.value.uuid,
      slotsPropsPropsMap,
    );
  }
};

const nodeData = computed<CraftNodeDatasource | null>(() =>
  selectedNode.value
    ? nodeDataMap.value[selectedNode.value.uuid] ?? null
    : null,
);

const handleNodeDataUpdate = (data: CraftNodeDatasource | null) => {
  if (selectedNode.value) {
    editor.setNodeData(selectedNode.value.uuid, data);
  }
};
</script>

<style lang="scss" scoped>
</style>
