<template>
  <CraftEditorPanelForm
    :craft-node="craftNode"
    :schema="schema"
    :model="formModel"
    @update="onUpdate"
  >
    <template #panel-content="{ craftNode: slotNode, model, handleFormInput, schema: slotSchema, setFormBaseline }">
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
          @input="
            (v) => {
              formInteracted = true;
              handleFormInput(v);
            }
          "
          @node="(formNode) => captureFormBaseline(formNode, slotNode, model, setFormBaseline)"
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
import { computed, inject, toRaw, toRefs, type ComputedRef } from "vue";
import { CraftNode } from "../lib/craftNode";
import CraftNodeResolver from "../lib/CraftNodeResolver";
import { componentPropDefaults } from "../lib/componentPropDefaults";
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

const resolver = inject<ComputedRef<CraftNodeResolver<T>>>("resolver");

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

// The node a <FormKit> component emits through @node. @formkit/vue 2 bundles
// its own @formkit/core, so the emitted node's declared type does not match
// the hoisted core this package imports its schema types from — only the
// settled-listener and value shape are needed here.
type SettleableFormNode = {
  value: unknown;
  on: (
    event: "settled",
    listener: (event: { payload: boolean }) => void,
  ) => string;
  off: (receipt: string) => unknown;
};

// FormKit can normalize the seed on its own (a select falls back to its first
// option when no value matches), so the value the form settles on is passed
// back as the diff baseline: fields the author never touched can then never
// leak into an update.
let formInteracted = false;
const captureFormBaseline = (
  formNode: SettleableFormNode,
  craftNode: CraftNode | undefined,
  model: Record<string, unknown>,
  setFormBaseline: (
    value: Record<string, unknown>,
    node?: CraftNode,
  ) => void,
) => {
  formInteracted = false;
  setFormBaseline({ ...model }, craftNode);
  // @node fires during setup, while the form still reports `isSettled` and an
  // empty value — children have not hydrated yet. The first `settled` event
  // lands after hydration, with FormKit's own normalizations (like a select's
  // first option) already in the value. A settle caused by the author's first
  // edit instead of hydration must not become the baseline.
  const receipt = formNode.on("settled", ({ payload: isSettled }) => {
    if (!isSettled && !formInteracted) return;
    formNode.off(receipt);
    if (formInteracted) return;
    const value = formNode.value;
    if (value && typeof value === "object" && !Array.isArray(value)) {
      setFormBaseline({ ...(value as Record<string, unknown>) }, craftNode);
    }
  });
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
// The form shows the values the node renders with: the component's own prop
// defaults, then the resolver's defaultProps, then the node's explicit props.
// With a translation shown, `content` stands for that language's entry.
const formModel = computed(() => {
  const node = craftNode.value;
  if (!node) return {};
  const locale = shownLocale.value;
  return {
    ...componentPropDefaults(resolver?.value?.resolveComponent(node)),
    ...resolver?.value?.getDefaultProps(node),
    ...node.props,
    ...(locale ? { content: translations.value?.[locale] } : {}),
  };
});
const onUpdate = (values: Record<string, unknown>) => {
  const locale = shownLocale.value;
  if (!locale) return emit("update:props", values);
  const { content, ...rest } = values;
  if (typeof content !== "string") return emit("update:props", rest);
  emit("update:props", {
    ...rest,
    translations: { ...translations.value, [locale]: content },
  });
};
</script>
