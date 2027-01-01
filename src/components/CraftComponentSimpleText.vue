<template>
  <component
    :is="target"
    v-bind="boundAttrs"
    :class="{
      'pre-wrap': !isEditing,
      'editable-text': editorEnabled,
      'is-editable': editorEnabled,
      'is-editing': isEditing,
    }"
    @dblclick="handleDoubleClick"
  >
    {{ isEditing ? "" : text }}
    <textarea
      v-if="isEditing"
      ref="textareaRef"
      class="editable-text__textarea"
      :value="draft"
      @input="onInput"
      @blur="finishEditing"
      @keyup.enter.exact="finishEditing"
      @keyup.esc="cancelEditing"
    />
  </component>
</template>

<script lang="ts" setup>
import { ref, computed, inject, watch, nextTick, toRefs, useAttrs, type Ref } from "vue";
import type { CraftNode } from "../lib/craftNode";
import { bindableProps, storedName } from "@versa-stack/craft-core";
import { renderable, TEXT_KEYS } from "../lib/bindProps";
import { useEditor } from "../store/editor";
import { shownTextLocale } from "../lib/richText";
import { vCraftRichTextKey } from "./richTextContext";

interface Props {
  content?: string;
  placeholder?: string;
  componentName?: string;
  translations?: Record<string, string>;
  locale?: string | null;
  fallbackLocale?: string | null;
}

const props = withDefaults(defineProps<Props>(), {
  content: "Lorem ipsum dolor sit amet...",
  placeholder: "",
  componentName: "div",
  translations: undefined,
  locale: null,
  fallbackLocale: null,
});

const emit = defineEmits<{
  (e: "update:content", value: string): void;
}>();

defineOptions({ inheritAttrs: false });

// What falls through is judged by the element it lands on: `text` must not
// reach an element such as `a`, where it would replace the shown content.
const attrs = useAttrs();
const target = computed(() => renderable(storedName(props.componentName)));
const boundAttrs = computed(() =>
  bindableProps(attrs, typeof target.value === "string" ? target.value : "", TEXT_KEYS),
);

const getEditor = () => {
  try {
    return useEditor()
  } catch {
    return null
  }
}

const editor = getEditor();
const enabled = editor ? toRefs(editor).enabled : ref(false);

const isEditing = ref(false);
const textareaRef = ref<HTMLTextAreaElement | null>(null);
const originalValue = ref("");
// What is typed. A re-render writes the bound value back into the textarea.
const draft = ref("");
const craftNode = inject<Ref<CraftNode> | undefined>("craftNode", undefined);

// The language and fallback resolve as for rich text: the node's, else the site's.
const site = inject(vCraftRichTextKey, undefined);
const shownLocale = computed(() => shownTextLocale(props, site?.value));
const text = computed(() => props.translations?.[shownLocale.value ?? ""] ?? props.content);

const editorEnabled = computed(() => !!editor && enabled.value);
const canEdit = computed(() => editorEnabled.value && !isEditing.value);

const handleDoubleClick = () => {
  if (canEdit.value) startEditing();
};

const startEditing = () => {
  originalValue.value = text.value;
  draft.value = text.value;
  isEditing.value = true;
  editor?.disableDragging();
  nextTick(() => {
    if (textareaRef.value) {
      textareaRef.value.focus();
      adjustTextareaHeight();
    }
  });
};

const adjustTextareaHeight = () => {
  if (textareaRef.value) {
    textareaRef.value.style.height = "auto";
    textareaRef.value.style.height = `${textareaRef.value.scrollHeight}px`;
  }
};

const onInput = (event: Event) => {
  draft.value = (event.target as HTMLTextAreaElement).value;
  adjustTextareaHeight();
};

const finishEditing = async () => {
  editor?.enableDragging();
  if (!isEditing.value) return;

  isEditing.value = false;
  const newValue = textareaRef.value?.value.trim() ?? text.value;

  const uuid = craftNode?.value?.uuid;
  if (newValue === text.value || !uuid) return;
  const node: CraftNode | undefined = editor?.nodeMap.get(uuid) ?? craftNode?.value;
  if (!node) return;
  const locale = shownLocale.value;
  editor?.replaceNode(uuid, {
    ...node,
    props: {
      ...node.props,
      ...(locale
        ? { translations: { ...props.translations, [locale]: newValue } }
        : { content: newValue }),
    },
  });
  if (locale) return;

  await nextTick();
  emit("update:content", newValue);
};

const cancelEditing = () => {
  isEditing.value = false;
  if (!shownLocale.value) emit("update:content", originalValue.value);
};

if (editor) {
  watch(enabled, (newValue) => {
    if (!newValue && isEditing.value) cancelEditing();
  });
}
</script>

<style lang="scss">
.pre-wrap {
  white-space: pre-wrap;
}

.editable-text.is-editable:hover {
  background-color: rgba(0, 0, 0, 0.05);
  cursor: pointer;
}

.editable-text.is-editing {
  display: inline-block;
  width: 100%;
}

.editable-text__textarea {
  font: inherit;
  border: none;
  background: none;
  outline: none;
  width: 100%;
  resize: none;
  overflow: hidden;
  min-height: 1em;
  line-height: inherit;
  padding: 0.12em;
  margin: 0;
}

.editable-text__textarea:focus {
  border: none;
}
</style>
