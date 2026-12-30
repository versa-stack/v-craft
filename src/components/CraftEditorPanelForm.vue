<template>
  <slot
    name="panel-content"
    :craft-node="craftNode"
    :model="computedModel"
    :handle-form-input="handleFormInput"
    :schema="schema"
  />
</template>

<script lang="ts" setup generic="T extends FormKitSchemaDefinition, V, N">

import { computed, toRef, onUnmounted } from "vue";
import { debounce } from "lodash-es";
import type { CraftNode } from "../lib/craftNode";
import { FormKitSchemaDefinition } from '@formkit/core';

export interface Props<T extends FormKitSchemaDefinition, V, _N> {
  craftNode?: CraftNode;
  model?: V;
  schema?: T;
}

const props = withDefaults(defineProps<Props<T, V, N>>(), {
  craftNode: undefined,
  model: undefined,
  schema: () => ({} as T),
});

const emit = defineEmits<{
  (e: "update", value: V): void;
}>();

const modelRef = toRef(props, "model");
const schema = toRef(props, "schema");
const craftNode = toRef(props, "craftNode");

const computedModel = computed(() =>
  modelRef.value ? { ...modelRef.value } : ({} as V)
);

// The listener writes to the node shown now, so values typed for another one are dropped.
const debouncedEmit = debounce((value: V, node?: CraftNode) => {
  if (node === props.craftNode) emit("update", value);
}, 50);

const handleFormInput = (value: V) => {
  if (value !== undefined && value !== null) {
    debouncedEmit(value, props.craftNode);
  }
};

onUnmounted(() => debouncedEmit.cancel());
</script>
