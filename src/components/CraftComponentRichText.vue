<template>
  <div
    ref="wrapperRef"
    :class="{ 'v-craft-editable-rich-text': isEditTrigger }"
    :tabindex="isEditTrigger ? 0 : undefined"
    :role="isEditTrigger ? 'button' : undefined"
    :aria-label="isEditTrigger ? labels.edit : undefined"
    @dblclick="startEditing"
    @keydown.self="handleKeyStart"
  >
    <component
      :is="editingComponent"
      v-if="editingComponent"
      :content="resolvedContent"
      :color-tokens="colorTokens"
      :font-family-tokens="fontFamilyTokens"
      :font-size-tokens="fontSizeTokens"
      :resolve-token="resolveToken"
      :messages="messages"
      @update:content="draft = $event"
      @done="finishEditing"
    />
    <CraftRichTextViewer
      v-else
      :content="content"
      :translations="translations"
      :locale="locale"
      :fallback-locale="fallbackLocale"
      :resolve-token="resolveToken"
      :interactive-links="!editorEnabled"
    />
    <span
      v-if="loadError"
      role="alert"
    >{{ labels.loadError }}</span>
  </div>
</template>

<script setup lang="ts">
import { computed, inject, nextTick, onBeforeUnmount, ref, shallowRef, watch, type Ref } from "vue";
import type { CraftNode } from "../lib/craftNode";
import {
  defaultRichTextMessages,
  resolveRichTextContent,
  type RichTextDocument,
  type RichTextEditorMessages,
  type RichTextTokenResolver,
  type RichTextTranslations,
} from "../lib/richText";
import { useEditor } from "../store/editor";
import CraftRichTextViewer from "./CraftRichTextViewer.vue";
import type { loadRichTextEditor } from "./lazyRichTextEditor";
import { richTextEditorKey } from "./richTextEditorContext";

const props = withDefaults(defineProps<{
  content?: RichTextDocument | null;
  translations?: RichTextTranslations | null;
  locale?: string | null;
  fallbackLocale?: string | null;
  messages?: Partial<RichTextEditorMessages>;
  colorTokens?: readonly string[];
  fontFamilyTokens?: readonly string[];
  fontSizeTokens?: readonly string[];
  resolveToken?: RichTextTokenResolver;
}>(), {
  content: null,
  translations: null,
  locale: null,
  fallbackLocale: null,
  messages: undefined,
  colorTokens: undefined,
  fontFamilyTokens: undefined,
  fontSizeTokens: undefined,
  resolveToken: undefined,
});

const emit = defineEmits<{
  "update:content": [value: RichTextDocument];
  "update:translations": [value: RichTextTranslations];
}>();
const labels = computed(() => ({ ...defaultRichTextMessages, ...props.messages }));
const resolvedContent = computed(() =>
  resolveRichTextContent(props.content, props.translations, props.locale, props.fallbackLocale),
);
const editTargetLocale = computed(() => {
  if (props.locale) return props.locale;
  const fallback = props.fallbackLocale;
  return fallback && resolveRichTextContent(null, props.translations, fallback) ? fallback : undefined;
});

function getEditor() {
  try {
    return useEditor();
  } catch {
    return null;
  }
}

const editorContext = inject(richTextEditorKey, undefined);
const editor = editorContext ? getEditor() : null;
const craftNode = inject<Ref<CraftNode> | undefined>("craftNode", undefined);
const editorEnabled = computed(() => !!editor?.enabled);
const canEdit = computed(() => editorEnabled.value && editorContext?.currentUuid() === craftNode?.value.uuid);
const wrapperRef = ref<HTMLElement>();
const editingComponent = shallowRef<Awaited<ReturnType<typeof loadRichTextEditor>>>();
const isEditTrigger = computed(() => canEdit.value && !editingComponent.value);
const loadError = ref(false);
let draft: RichTextDocument | undefined;
let editingLocale: string | undefined;
let pending = false;
let disposed = false;

function handleKeyStart(event: KeyboardEvent) {
  if (!isEditTrigger.value || (event.key !== "Enter" && event.key !== " ")) return;
  event.preventDefault();
  void startEditing();
}

async function startEditing() {
  if (!editor || !editorContext || !canEdit.value || editingComponent.value || pending) return;
  pending = true;
  loadError.value = false;
  const selectedUuid = editor.selectedUuid;
  try {
    const component = await editorContext.load();
    if (!disposed && canEdit.value && editor.selectedUuid === selectedUuid) {
      editor.disableDragging();
      editingLocale = editTargetLocale.value;
      editingComponent.value = component;
    }
  } catch {
    if (!disposed) loadError.value = true;
  } finally {
    pending = false;
  }
}

function finishEditing() {
  if (!editingComponent.value) return;
  editingComponent.value = undefined;
  editor?.enableDragging();
  void nextTick(() => {
    const wrapper = wrapperRef.value;
    const document = wrapper?.ownerDocument;
    if (canEdit.value && document?.hasFocus() && document.activeElement === document.body) {
      wrapper?.focus();
    }
  });
  if (!draft) return;
  const content = draft;
  draft = undefined;
  const uuid = craftNode?.value.uuid;
  const node = uuid ? editor?.nodeMap.get(uuid) ?? craftNode?.value : undefined;
  if (editingLocale) {
    const nodeTranslations: RichTextTranslations = {
      ...(node?.props?.translations as RichTextTranslations | undefined),
      [editingLocale]: content,
    };
    if (node) {
      editor?.nodeMap.set(node.uuid, { ...node, props: { ...node.props, translations: nodeTranslations } });
    }
    emit("update:translations", { ...props.translations, ...nodeTranslations });
    return;
  }
  if (node) {
    editor?.nodeMap.set(node.uuid, { ...node, props: { ...node.props, content } });
  }
  emit("update:content", content);
}

watch([() => props.locale, editTargetLocale], finishEditing);

watch(() => editor?.enabled, (enabled) => {
  if (!enabled) finishEditing();
}, { flush: "sync" });

onBeforeUnmount(() => {
  disposed = true;
  if (editingComponent.value) editor?.enableDragging();
});
</script>

<style scoped>
.v-craft-editable-rich-text {
  min-height: 1.5em;
}

.v-craft-editable-rich-text:hover {
  background: #0000000d;
  cursor: text;
}
</style>
