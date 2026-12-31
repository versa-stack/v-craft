<template>
  <slot
    name="panel-content"
    :craft-node="craftNode"
    :model="computedModel"
    :handle-form-input="handleFormInput"
    :schema="schema"
    :set-form-baseline="setFormBaseline"
  />
</template>

<script lang="ts" setup generic="T extends FormKitSchemaDefinition, V, N">

import { computed, toRef, onUnmounted } from "vue";
import { debounce, isEqual } from "lodash-es";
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

// FormKit always reports the whole form value, so a baseline of what it last
// reported is kept and only keys that changed against it are emitted. That
// way untouched fields are never written back into the node.
let lastFormValue: Record<string, unknown> = {
  ...(computedModel.value as Record<string, unknown>),
};

// FormKit normalizes seeded values on its own (e.g. a select falls back to
// its first option when the seed has no match), so the slot can pass back the
// value a rendered form settled on; that is the baseline untouched fields
// must diff against.
const setFormBaseline = (value: V, node?: CraftNode) => {
  if (value !== undefined && value !== null && node === props.craftNode) {
    lastFormValue = { ...(value as Record<string, unknown>) };
  }
};

// The listener writes to the node shown now, so values typed for another one are dropped.
const debouncedEmit = debounce((value: V, node?: CraftNode) => {
  if (node !== props.craftNode) return;
  const next = value as Record<string, unknown>;
  const patch: Record<string, unknown> = {};
  Object.keys(next).forEach((key) => {
    if (!isEqual(next[key], lastFormValue[key])) {
      patch[key] = next[key];
    }
  });
  lastFormValue = { ...next };
  if (Object.keys(patch).length) {
    emit("update", patch as V);
  }
}, 50);

const handleFormInput = (value: V) => {
  if (value !== undefined && value !== null) {
    debouncedEmit(value, props.craftNode);
  }
};

onUnmounted(() => debouncedEmit.cancel());
</script>
