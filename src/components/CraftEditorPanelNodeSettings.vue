<template>
  <CraftEditorPanelForm
    :craft-node="craftNode"
    :schema="schema"
    :model="craftNode?.props"
    @update="(v) => emit('update:props', v)"
  >
    <template #panel-content="{ craftNode: slotNode, model, handleFormInput, schema: slotSchema }">
      <fieldset
        v-if="slotSchema"
        class="v-craft-panel-settings formkit-fieldset v-craft-scrollable-content"
      >
        <legend class="formkit-legend">
          Properties
        </legend>
        <FormKit
          :key="formKey(slotNode)"
          type="form"
          :value="model"
          :actions="false"
          @input="handleFormInput"
        >
          <FormKitSchema :schema="slotSchema" />
        </FormKit>
      </fieldset>
    </template>
  </CraftEditorPanelForm>
</template>

<script
  lang="ts"
  setup
  generic="T extends FormKitSchemaDefinition = FormKitSchemaDefinition"
>
import { type FormKitSchemaDefinition } from "@formkit/core";
import { FormKit, FormKitSchema } from "@formkit/vue";
import { toRaw, toRefs } from "vue";
import { CraftNode } from "../lib/craftNode";

const props = withDefaults(
  defineProps<{
    craftNode?: CraftNode;
    schema?: T;
  }>(),
  {
    craftNode: undefined,
    schema: () => ({}) as T,
  },
);

const { craftNode, schema } = toRefs(props);

// A FormKit form reads `value` once, then holds its own copy. A node that was
// replaced needs a new form, or the old one writes its values back onto it.
const formKeys = new WeakMap<object, number>();
let lastKey = 0;
const formKey = (node?: CraftNode) => {
  if (!node) return 0;
  const raw = toRaw(node);
  const key = formKeys.get(raw) ?? ++lastKey;
  formKeys.set(raw, key);
  return key;
};

const emit = defineEmits<{
  (e: "update:props", value: Record<string, unknown>): void;
}>();
</script>
