<template>
  <div
    :class="{ 'v-craft-editable-rich-text': canEdit && !editingComponent }"
    @dblclick="startEditing"
  >
    <component
      :is="editingComponent"
      v-if="editingComponent"
      v-bind="props"
      @update:content="draft = $event"
      @done="finishEditing"
    />
    <CraftRichTextViewer
      v-else
      :content="content"
      :resolve-token="resolveToken"
    />
    <span
      v-if="loadError"
      role="alert"
    >The rich text editor could not load. Double-click to retry.</span>
  </div>
</template>

<script setup lang="ts">
import { computed, inject, onBeforeUnmount, ref, shallowRef, watch, type Ref } from "vue";
import type { CraftNode } from "../lib/craftNode";
import type { RichTextDocument, RichTextTokenResolver } from "../lib/richText";
import { useEditor } from "../store/editor";
import CraftRichTextViewer from "./CraftRichTextViewer.vue";
import type { loadRichTextEditor } from "./lazyRichTextEditor";
import { richTextEditorKey } from "./richTextEditorContext";

const props = withDefaults(defineProps<{
  content?: RichTextDocument | null;
  colorTokens?: readonly string[];
  fontFamilyTokens?: readonly string[];
  fontSizeTokens?: readonly string[];
  resolveToken?: RichTextTokenResolver;
}>(), {
  content: null,
  colorTokens: undefined,
  fontFamilyTokens: undefined,
  fontSizeTokens: undefined,
  resolveToken: undefined,
});

const emit = defineEmits<{ "update:content": [value: RichTextDocument] }>();

function getEditor() {
  try {
    return useEditor();
  } catch {
    return null;
  }
}

const editorContext = inject(richTextEditorKey);
const editor = editorContext ? getEditor() : null;
const craftNode = inject<Ref<CraftNode> | undefined>("craftNode", undefined);
const canEdit = computed(() => editor?.enabled && editorContext?.currentUuid() === craftNode?.value.uuid);
const editingComponent = shallowRef<Awaited<ReturnType<typeof loadRichTextEditor>>>();
const loadError = ref(false);
let draft: RichTextDocument | undefined;
let pending = false;
let disposed = false;

async function startEditing() {
  if (!editor || !editorContext || !canEdit.value || editingComponent.value || pending) return;
  pending = true;
  loadError.value = false;
  const selectedUuid = editor.selectedUuid;
  try {
    const component = await editorContext.load();
    if (!disposed && canEdit.value && editor.selectedUuid === selectedUuid) {
      editor.disableDragging();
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
  if (!draft) return;
  const content = draft;
  draft = undefined;
  const uuid = craftNode?.value.uuid;
  const node = uuid ? editor?.nodeMap.get(uuid) ?? craftNode?.value : undefined;
  if (node) {
    editor?.nodeMap.set(node.uuid, { ...node, props: { ...node.props, content } });
  }
  emit("update:content", content);
}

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
