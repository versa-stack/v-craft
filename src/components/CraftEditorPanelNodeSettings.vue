<template>
  <CraftEditorPanelForm
    :craft-node="craftNode"
    :schema="schema"
    :model="formModel"
    @update="onUpdate"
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
          :key="`${formKey(slotNode)}:${shownLocale ?? ''}`"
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
import { computed, inject, toRaw, toRefs } from "vue";
import { CraftNode } from "../lib/craftNode";
import { shownTextLocale } from "../lib/richText";
import CraftEditorPanelForm from "./CraftEditorPanelForm.vue";
import { vCraftRichTextKey } from "./richTextContext";

const props = withDefaults(
  defineProps<{
    craftNode?: CraftNode | null;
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

// A translated plain text is edited where it is shown: the form's `content`
// stands for the entry of that language, and `content` itself stays.
const site = inject(vCraftRichTextKey, undefined);
const shownLocale = computed(() =>
  craftNode.value?.componentName === "CraftComponentSimpleText"
    ? shownTextLocale(craftNode.value.props, site?.value)
    : undefined,
);
const translations = computed(
  () => craftNode.value?.props.translations as Record<string, string> | undefined,
);
const formModel = computed(() => {
  const nodeProps = craftNode.value?.props;
  const locale = shownLocale.value;
  return locale ? { ...nodeProps, content: translations.value?.[locale] } : nodeProps;
});
const onUpdate = (values: Record<string, unknown>) => {
  const locale = shownLocale.value;
  if (!locale) return emit("update:props", values);
  const { content, ...rest } = values;
  emit("update:props", {
    ...rest,
    translations: {
      ...translations.value,
      ...(typeof content === "string" ? { [locale]: content } : {}),
    },
  });
};
</script>
