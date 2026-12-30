<template>
  <div
    ref="wrapperRef"
    :class="{ 'v-craft-editable-rich-text': isEditTrigger }"
    :tabindex="tabIndex"
    :role="isEditTrigger ? 'button' : undefined"
    :aria-label="isEditTrigger ? labels.edit : undefined"
    @dblclick="startEditing"
    @keydown.self="handleKeyStart"
  >
    <component
      :is="editingComponent"
      v-if="editingComponent"
      :content="editingContent"
      :color-tokens="effectiveColorTokens"
      :font-family-tokens="effectiveFontFamilyTokens"
      :font-size-tokens="effectiveFontSizeTokens"
      :resolve-token="effectiveResolveToken"
      :messages="mergedMessages"
      :locale="editingLocale ?? null"
      :language-options="languageOptions"
      @update:content="draft = $event"
      @update:locale="onLocaleChange"
      @done="finishEditing"
      @ready="onEditorReady"
    />
    <CraftRichTextViewer
      v-else
      :content="content"
      :translations="translations"
      :locale="effectiveLocale"
      :fallback-locale="effectiveFallbackLocale"
      :resolve-token="effectiveResolveToken"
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
  isRichTextDocument,
  resolveRichTextContent,
  type RichTextDocument,
  type RichTextEditorMessages,
  type RichTextTokenResolver,
  type RichTextTranslations,
} from "../lib/richText";
import { useEditor } from "../store/editor";
import CraftRichTextViewer from "./CraftRichTextViewer.vue";
import type { loadRichTextEditor } from "./lazyRichTextEditor";
import { vCraftRichTextKey } from "./richTextContext";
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
const siteContext = inject(vCraftRichTextKey, undefined);
const site = computed(() => siteContext?.value ?? {});
const effectiveLocale = computed(() => props.locale ?? site.value.locale ?? null);
const effectiveFallbackLocale = computed(
  () => props.fallbackLocale ?? site.value.fallbackLocale ?? null,
);
const effectiveResolveToken = computed(
  () => props.resolveToken ?? site.value.resolveToken,
);
const effectiveColorTokens = computed(
  () => props.colorTokens ?? site.value.colorTokens,
);
const effectiveFontFamilyTokens = computed(
  () => props.fontFamilyTokens ?? site.value.fontFamilyTokens,
);
const effectiveFontSizeTokens = computed(
  () => props.fontSizeTokens ?? site.value.fontSizeTokens,
);
const mergedMessages = computed(() => ({
  ...site.value.messages,
  ...props.messages,
}));
const labels = computed(() => ({
  ...defaultRichTextMessages,
  ...mergedMessages.value,
}));
const editTargetLocale = computed(() => {
  if (effectiveLocale.value) return effectiveLocale.value;
  const fallback = effectiveFallbackLocale.value;
  return fallback && resolveRichTextContent(null, props.translations, fallback) ? fallback : undefined;
});

function onLocaleChange(next: string | null) {
  const target = next ?? undefined;
  if (target === editingLocale.value) return;
  if (draft) {
    drafts.set(editingLocale.value ?? "", draft);
  }
  draft = drafts.get(target ?? "");
  editingLocale.value = target;
}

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
// The block keeps the focus while the editor mounts: without a tabindex it
// would drop to the body, and the keys typed until the editor takes it with it.
const tabIndex = computed(() => {
  if (!canEdit.value) return undefined;
  return isEditTrigger.value ? 0 : -1;
});
const loadError = ref(false);
const editingLocale = ref<string | undefined>();
const drafts = new Map<string, RichTextDocument>();
const editingContent = computed(() =>
  drafts.get(editingLocale.value ?? "") ??
  resolveRichTextContent(
    props.content,
    props.translations,
    editingLocale.value ?? null,
    effectiveFallbackLocale.value,
  ),
);
const languageOptions = computed(() => {
  const locales = new Set<string>();
  for (const locale of site.value.languages ?? []) locales.add(locale);
  if (effectiveLocale.value) locales.add(effectiveLocale.value);
  if (effectiveFallbackLocale.value) locales.add(effectiveFallbackLocale.value);
  for (const locale of Object.keys(props.translations ?? {})) locales.add(locale);
  if (!locales.size) return [];
  const options = [{ value: "", label: labels.value.defaultLanguage }];
  for (const locale of locales) {
    options.push({
      value: locale,
      label: isRichTextDocument(props.translations?.[locale])
        ? locale
        : `${locale} (${labels.value.noText})`,
    });
  }
  return options;
});
let draft: RichTextDocument | undefined;
let pending = false;
let pendingText = "";
let editorApi: { insertText: (text: string) => void } | null = null;
let disposed = false;

function handleKeyStart(event: KeyboardEvent) {
  const printable =
    event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey;
  if (pending) {
    if (printable) {
      pendingText += event.key;
      event.preventDefault();
    }
    return;
  }
  if (editorApi && printable) {
    event.preventDefault();
    editorApi.insertText(event.key);
    return;
  }
  if (!isEditTrigger.value || (event.key !== "Enter" && event.key !== " ")) return;
  event.preventDefault();
  void startEditing();
}

function onEditorReady(api: { insertText: (text: string) => void }) {
  editorApi = api;
  if (pendingText) api.insertText(pendingText);
  pendingText = "";
  pending = false;
}

async function startEditing() {
  if (!editor || !editorContext || !canEdit.value || editingComponent.value || pending) return;
  pending = true;
  pendingText = "";
  loadError.value = false;
  const selectedUuid = editor.selectedUuid;
  try {
    const component = await editorContext.load();
    if (!disposed && canEdit.value && editor.selectedUuid === selectedUuid) {
      editor.disableDragging();
      editingLocale.value = editTargetLocale.value;
      editingComponent.value = component;
      return;
    }
  } catch {
    if (!disposed) loadError.value = true;
  }
  pending = false;
  pendingText = "";
}

function finishEditing() {
  if (!editingComponent.value) return;
  editingComponent.value = undefined;
  editorApi = null;
  pending = false;
  pendingText = "";
  editor?.enableDragging();
  void nextTick(() => {
    const wrapper = wrapperRef.value;
    const document = wrapper?.ownerDocument;
    if (canEdit.value && document?.hasFocus() && document.activeElement === document.body) {
      wrapper?.focus();
    }
  });
  if (draft) {
    drafts.set(editingLocale.value ?? "", draft);
    draft = undefined;
  }
  editingLocale.value = undefined;
  if (!drafts.size) return;
  const uuid = craftNode?.value.uuid;
  const node = uuid ? editor?.nodeMap.get(uuid) ?? craftNode?.value : undefined;
  const localeDrafts = Object.fromEntries(
    [...drafts].filter(([key]) => key !== ""),
  ) as RichTextTranslations;
  const baseDraft = drafts.get("");
  drafts.clear();
  const nodeTranslations = Object.keys(localeDrafts).length
    ? ({
        ...(node?.props?.translations as RichTextTranslations | undefined),
        ...localeDrafts,
      } as RichTextTranslations)
    : undefined;
  if (node) {
    editor?.replaceNode(node.uuid, {
      ...node,
      props: {
        ...node.props,
        ...(baseDraft ? { content: baseDraft } : {}),
        ...(nodeTranslations ? { translations: nodeTranslations } : {}),
      },
    });
  }
  if (nodeTranslations) {
    emit("update:translations", { ...props.translations, ...nodeTranslations });
  }
  if (baseDraft) {
    emit("update:content", baseDraft);
  }
}

watch([effectiveLocale, editTargetLocale], finishEditing);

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
