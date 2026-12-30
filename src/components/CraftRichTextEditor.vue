<template>
  <div
    ref="root"
    class="v-craft-rich-text-edit"
    @click.stop
    @focusout="handleFocusOut"
    @keydown.esc.stop.prevent="finish"
    @keydown.alt.f10="focusToolbar"
  >
    <select
      v-if="editableContent && languageOptions.length > 1"
      class="v-craft-rich-text-language"
      :aria-label="labels.language"
      :value="locale ?? ''"
      @pointerdown="selectInteractionModality = 'pointer'"
      @keydown="selectInteractionModality = 'keyboard'"
      @change="onLocaleSelect"
    >
      <option
        v-for="option in languageOptions"
        :key="option.value"
        :value="option.value"
      >
        {{ option.label }}
      </option>
    </select>
    <EditorContent
      v-if="editableContent"
      class="v-craft-rich-text-editor__content"
      :editor="editor"
    />
    <template v-else>
      <CraftRichTextViewer
        :content="content"
        :resolve-token="resolveToken"
        :interactive-links="false"
      />
      <p role="alert">
        {{ labels.openError }}
      </p>
      <button
        ref="closeButton"
        type="button"
        @click="finish"
      >
        {{ labels.done }}
      </button>
    </template>
    <div
      v-if="anchor"
      ref="toolbar"
      class="v-craft-rich-text-toolbar"
      :style="anchor"
      role="group"
      :aria-label="labels.toolbar"
    >
      <button
        v-for="button in markButtons"
        :key="button"
        type="button"
        :aria-label="labels[button]"
        :aria-pressed="isActive(button)"
        @mousedown.prevent
        @click="toggleMark(button)"
      >
        {{ labels[`${button}Text`] }}
      </button>
      <select
        :aria-label="labels.blockFormat"
        :value="toolbarValues.block"
        @pointerdown="selectInteractionModality = 'pointer'"
        @keydown="selectInteractionModality = 'keyboard'"
        @change="setBlock"
      >
        <option
          value=""
          disabled
          selected
        >
          {{ labels.block }}
        </option>
        <option value="0">
          {{ labels.paragraph }}
        </option>
        <option
          v-for="level in headingLevels"
          :key="level"
          :value="level"
        >
          {{ labels.heading.replace("{level}", String(level)) }}
        </option>
      </select>
      <select
        :aria-label="labels.textAlignment"
        :value="toolbarValues.alignment"
        @pointerdown="selectInteractionModality = 'pointer'"
        @keydown="selectInteractionModality = 'keyboard'"
        @change="setAlignment"
      >
        <option
          value=""
          disabled
          selected
        >
          {{ labels.align }}
        </option>
        <option
          v-for="alignment in alignments"
          :key="alignment"
          :value="alignment"
        >
          {{ labels[alignment] }}
        </option>
      </select>
      <select
        v-for="control in styleControls"
        :key="control.kind"
        :aria-label="control.label"
        :value="toolbarValues[control.kind]"
        @pointerdown="selectInteractionModality = 'pointer'"
        @keydown="selectInteractionModality = 'keyboard'"
        @change="setStyleFromSelect(control.kind, $event)"
      >
        <option
          value=""
          disabled
          selected
        >
          {{ control.label }}
        </option>
        <option value=" ">
          {{ labels.defaultStyle }}
        </option>
        <option
          v-for="token in control.tokens"
          :key="token"
          :value="token"
        >
          {{ token }}
        </option>
      </select>
      <form
        class="v-craft-rich-text-fields"
        @submit.stop.prevent="applyColor"
      >
        <input
          v-model="customColor"
          :aria-label="labels.customColor"
          :placeholder="labels.customColorPlaceholder"
        >
        <button type="submit">
          {{ labels.applyColor }}
        </button>
      </form>
      <form
        class="v-craft-rich-text-fields"
        @submit.stop.prevent="applyLink"
      >
        <input
          v-model="href"
          :aria-label="labels.linkUrl"
          :placeholder="labels.linkUrl"
        >
        <label><input
          v-model="openInNewTab"
          type="checkbox"
        > {{ labels.newTab }}</label>
        <button type="submit">
          {{ labels.applyLink }}
        </button>
        <button
          type="button"
          @mousedown.prevent
          @click="unsetLink"
        >
          {{ labels.removeLink }}
        </button>
      </form>
      <span
        v-if="error"
        role="alert"
      >{{ labels[error] }}</span>
      <button
        type="button"
        @mousedown.prevent
        @click="finish"
      >
        {{ labels.done }}
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { getSchema, type JSONContent } from "@tiptap/core";
import { TextAlign } from "@tiptap/extension-text-align";
import { TextStyle } from "@tiptap/extension-text-style";
import { StarterKit } from "@tiptap/starter-kit";
import { EditorContent, useEditor } from "@tiptap/vue-3";
import { computed, inject, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import {
  createEmptyRichTextDocument,
  defaultRichTextMessages,
  isRichTextDocument,
  isSafeRichTextHref,
  isValidHexColor,
  isValidThemeToken,
  type RichTextDocument,
  type RichTextEditorMessages,
  type RichTextTextAlign,
  type RichTextTokenKind,
  type RichTextTokenResolver,
} from "../lib/richText";
import CraftRichTextViewer from "./CraftRichTextViewer.vue";
import { vCraftRichTextKey } from "./richTextContext";

const props = withDefaults(defineProps<{
  content?: RichTextDocument | null;
  locale?: string | null;
  languageOptions?: { value: string; label: string }[];
  messages?: Partial<RichTextEditorMessages>;
  colorTokens?: readonly string[];
  fontFamilyTokens?: readonly string[];
  fontSizeTokens?: readonly string[];
  resolveToken?: RichTextTokenResolver;
}>(), {
  content: null,
  locale: null,
  languageOptions: () => [],
  messages: undefined,
  colorTokens: undefined,
  fontFamilyTokens: undefined,
  fontSizeTokens: undefined,
  resolveToken: undefined,
});

const emit = defineEmits<{
  "update:content": [value: RichTextDocument];
  "update:locale": [value: string | null];
  done: [];
  ready: [api: { insertText: (text: string) => void }];
}>();
const siteContext = inject(vCraftRichTextKey, undefined);
const site = computed(() => siteContext?.value ?? {});
const colorTokens = computed(
  () => props.colorTokens ?? site.value.colorTokens ?? ["black", "red-600", "blue-600"],
);
const fontFamilyTokens = computed(
  () => props.fontFamilyTokens ?? site.value.fontFamilyTokens ?? ["sans", "serif", "mono"],
);
const fontSizeTokens = computed(
  () => props.fontSizeTokens ?? site.value.fontSizeTokens ?? ["sm", "base", "lg", "xl", "2xl"],
);
const resolveToken = computed(
  () => props.resolveToken ?? site.value.resolveToken,
);

const root = ref<HTMLElement>();
const toolbar = ref<HTMLElement>();
const closeButton = ref<HTMLButtonElement>();
const anchor = ref<{ left: string; bottom: string }>();
const revision = ref(0);
const href = ref("");
const openInNewTab = ref(false);
const customColor = ref("");
const error = ref<"" | "nestingError" | "invalidColor" | "invalidLink">("");
let finished = false;
let toolbarRequested = false;
let selectInteractionModality: "pointer" | "keyboard" | null = null;

const headingLevels = [1, 2, 3, 4, 5, 6] as const;
const alignments: RichTextTextAlign[] = ["left", "center", "right", "justify"];
const markButtons = ["bold", "italic", "underline", "bulletList", "orderedList"] as const;
type Format = (typeof markButtons)[number];

const labels = computed(() => ({
  ...defaultRichTextMessages,
  ...site.value.messages,
  ...props.messages,
}));
const inputAttributes = computed(() => ({
  class: "v-craft-rich-text",
  // TipTap adds this rule to the page's own document only; inside the canvas
  // iframe the editable would collapse the spaces the author types.
  style: "white-space: pre-wrap",
  "aria-label": labels.value.textbox,
  role: "textbox",
  "aria-multiline": "true",
}));

const styles = {
  color: { property: "color", prefix: "color", attribute: "data-craft-color" },
  fontFamily: { property: "font-family", prefix: "font", attribute: "data-craft-font" },
  fontSize: { property: "font-size", prefix: "text", attribute: "data-craft-size" },
};
const styleControls = computed(() => ([
  { kind: "color", label: labels.value.color, tokens: colorTokens.value.filter(isValidThemeToken) },
  { kind: "fontFamily", label: labels.value.fontFamily, tokens: fontFamilyTokens.value.filter(isValidThemeToken) },
  { kind: "fontSize", label: labels.value.fontSize, tokens: fontSizeTokens.value.filter(isValidThemeToken) },
] as const));

function isStyleValue(kind: RichTextTokenKind, value: unknown): value is string {
  return isValidThemeToken(value) || (kind === "color" && isValidHexColor(value));
}

const TokenTextStyle = TextStyle.extend({
  addAttributes() {
    return Object.fromEntries((Object.keys(styles) as RichTextTokenKind[]).map((kind) => {
      const { property, prefix, attribute } = styles[kind];
      return [kind, {
        default: null,
        parseHTML: (element: HTMLElement) => {
          const token = element.getAttribute(attribute);
          return isStyleValue(kind, token) ? token : null;
        },
        renderHTML: (attrs: Record<string, unknown>) => {
          const token = attrs[kind];
          if (!isStyleValue(kind, token)) return {};
          const value = isValidHexColor(token) ? token
            : resolveToken.value ? resolveToken.value(kind, token) : `var(--${prefix}-${token})`;
          return value ? { [attribute]: token, style: `${property}: ${value}` } : { [attribute]: token };
        },
      }];
    }));
  },
  parseHTML() {
    return [
      ...Object.values(styles).map(({ attribute }) => ({ tag: `span[${attribute}]`, consuming: false })),
      ...(this.parent?.() ?? []),
    ];
  },
});

const extensions = [
  StarterKit.extend({
    addExtensions() {
      return this.parent?.().map((extension) => extension.name === "listItem"
        ? extension.extend({ content: "(paragraph | heading) block*" })
        : extension) ?? [];
    },
  }).configure({
    blockquote: false,
    code: false,
    codeBlock: false,
    horizontalRule: false,
    strike: false,
    trailingNode: false,
    link: {
      openOnClick: false,
      autolink: false,
      linkOnPaste: false,
      isAllowedUri: isSafeRichTextHref,
      HTMLAttributes: { target: null, rel: "noopener noreferrer" },
    },
  }),
  TextAlign.configure({ types: ["paragraph", "heading"], alignments }),
  TokenTextStyle,
];

function storageJSON(node: JSONContent): JSONContent {
  const result: JSONContent = { ...node };
  if (node.type === "orderedList") {
    const start = node.attrs?.start;
    result.attrs = typeof start === "number" && Number.isInteger(start) && start >= 1 && start <= 2_147_483_647
      ? { start }
      : { start: 1 };
  }
  if (node.marks) {
    result.marks = node.marks.map((mark) => mark.type === "link"
      ? { type: "link", attrs: { href: mark.attrs?.href, target: mark.attrs?.target === "_blank" ? "_blank" : null } }
      : mark);
  }
  if (node.content) result.content = node.content.map(storageJSON);
  return result;
}

function normalizeEditorNode(node: JSONContent): JSONContent[] {
  if (node.type === "text" && !node.text) return [];
  if (!node.content && node.type !== "listItem" && node.type !== "bulletList" && node.type !== "orderedList") return [node];
  const content = node.content?.flatMap(normalizeEditorNode) ?? [];
  if ((node.type === "bulletList" || node.type === "orderedList") && !content.length) return [];
  if (node.type === "listItem" && content[0]?.type !== "paragraph" && content[0]?.type !== "heading") {
    content.unshift({ type: "paragraph" });
  }
  return [{ ...node, content }];
}

function normalizeForEditor(
  value: RichTextDocument | null | undefined,
): JSONContent | null {
  if (value == null) return createEmptyRichTextDocument();
  if (!isRichTextDocument(value)) return null;
  try {
    const content = value.content?.flatMap(normalizeEditorNode);
    if (!content?.length) return createEmptyRichTextDocument();
    const normalized = storageJSON({ ...value, content });
    getSchema(extensions).nodeFromJSON(normalized).check();
    return normalized;
  } catch {
    return null;
  }
}

function initialContent(): JSONContent | null {
  return normalizeForEditor(props.content);
}

const editableContent = initialContent();
const editor = useEditor({
  extensions,
  editable: editableContent !== null,
  autofocus: editableContent ? "end" : false,
  content: editableContent ?? createEmptyRichTextDocument(),
  editorProps: { attributes: inputAttributes.value },
  onCreate: ({ editor }) => {
    emit("ready", {
      insertText: (text: string) => {
        const { state, dispatch } = editor.view;
        dispatch(state.tr.insertText(text));
      },
    });
  },
  onTransaction: () => { revision.value++; },
  onSelectionUpdate: ({ editor }) => {
    const link = editor.getAttributes("link");
    href.value = link.href ?? "";
    openInNewTab.value = link.target === "_blank";
    error.value = "";
    positionToolbar();
  },
  onUpdate: ({ editor }) => {
    if (!editableContent) return;
    const content = storageJSON(editor.getJSON());
    if (isRichTextDocument(content)) emit("update:content", content);
    else error.value = "nestingError";
    positionToolbar();
  },
});
watch(inputAttributes, (attributes) => editor.value?.setOptions({ editorProps: { attributes } }));
watch(
  [() => props.content, () => props.locale],
  () => {
    const normalized = normalizeForEditor(props.content);
    if (editor.value && normalized) {
      editor.value.commands.setContent(normalized, { emitUpdate: false });
    }
  },
);

function onLocaleSelect(event: Event) {
  const value = selectedOption(event);
  emit("update:locale", value === "" ? null : value);
  restoreFocusAfterSelect();
}

function singleValue<T>(values: Set<T>): T | undefined {
  return values.size === 1 ? values.values().next().value : undefined;
}

const toolbarValues = computed(() => {
  const values = { block: "", alignment: "", color: "", fontFamily: "", fontSize: "" };
  const state = revision.value > 0 ? editor.value?.state : undefined;
  if (!state) return values;

  const blocks = new Set<string>();
  const textAlignments = new Set<unknown>();
  const textStyles = { color: new Set<unknown>(), fontFamily: new Set<unknown>(), fontSize: new Set<unknown>() };
  const collectBlock = (type: string, attrs: Record<string, unknown>) => {
    blocks.add(type === "heading" ? String(attrs.level) : "0");
    textAlignments.add(attrs.textAlign);
  };
  const collectStyle = (attrs?: Record<string, unknown>) => {
    for (const { kind } of styleControls.value) textStyles[kind].add(attrs?.[kind] ?? null);
  };
  const { from, to, empty, $from } = state.selection;
  if (empty) {
    collectBlock($from.parent.type.name, $from.parent.attrs);
    collectStyle((state.storedMarks ?? $from.marks()).find((mark) => mark.type.name === "textStyle")?.attrs);
  } else {
    state.doc.nodesBetween(from, to, (node) => {
      if (node.isTextblock) collectBlock(node.type.name, node.attrs);
      if (node.isText) collectStyle(node.marks.find((mark) => mark.type.name === "textStyle")?.attrs);
    });
  }

  values.block = singleValue(blocks) ?? "";
  const alignment = singleValue(textAlignments);
  values.alignment = alignments.find((option) => option === alignment) ?? "";
  for (const { kind, tokens } of styleControls.value) {
    const token = singleValue(textStyles[kind]);
    values[kind] = token === null ? " " : tokens.find((option) => option === token) ?? "";
  }
  return values;
});

function positionToolbar() {
  if (!editor.value || !root.value || (editor.value.state.selection.empty && !toolbarRequested)) {
    anchor.value = undefined;
    return;
  }
  const bounds = root.value.getBoundingClientRect();
  const viewport = root.value.ownerDocument.documentElement;
  const selection = editor.value.state.selection;
  try {
    const start = editor.value.view.coordsAtPos(selection.from);
    const end = editor.value.view.coordsAtPos(selection.to);
    const center = (start.left + end.right) / 2;
    const top = Math.min(start.top, end.top);
    const bottom = Math.max(start.bottom, end.bottom);
    const height = toolbar.value?.offsetHeight ?? 0;
    const gap = 6;
    const below = top < height + gap && viewport.clientHeight - bottom > top;
    anchor.value = {
      left: `clamp(${gap - bounds.left}px, calc(${center - bounds.left}px - var(--toolbar-width) / 2), calc(100vw - ${bounds.left + gap}px - var(--toolbar-width)))`,
      bottom: `${below ? bounds.bottom - bottom - height - gap : bounds.bottom - top + gap}px`,
    };
    if (!toolbar.value) void nextTick(() => { if (toolbar.value) positionToolbar(); });
  } catch {
    anchor.value = { left: "0px", bottom: "calc(100% + 6px)" };
  }
}

async function focusToolbar(event: KeyboardEvent) {
  if (!editableContent || !editor.value || finished) return;
  event.preventDefault();
  event.stopPropagation();
  toolbarRequested = true;
  positionToolbar();
  await nextTick();
  toolbar.value?.querySelector<HTMLElement>("button:not(:disabled), select:not(:disabled), input:not(:disabled)")?.focus();
}

function isActive(format: Format) {
  return revision.value > 0 && !!editor.value?.isActive(format);
}

function toggleMark(format: Format) {
  const chain = editor.value?.chain().focus(undefined, { scrollIntoView: false });
  if (format === "bulletList") chain?.toggleBulletList().run();
  else if (format === "orderedList") chain?.toggleOrderedList().run();
  else chain?.toggleMark(format).run();
}

function selectedOption(event: Event) {
  return (event.target as HTMLSelectElement).value;
}

function restoreFocusAfterSelect() {
  if (selectInteractionModality === "pointer") {
    selectInteractionModality = null;
    editor.value?.commands.focus(undefined, { scrollIntoView: false });
  }
}

function setBlock(event: Event) {
  const value = selectedOption(event);
  const level = headingLevels.find((level) => String(level) === value);
  if (level) editor.value?.commands.setHeading({ level });
  else if (value === "0") editor.value?.commands.setParagraph();
  restoreFocusAfterSelect();
}

function setAlignment(event: Event) {
  const value = selectedOption(event);
  if (alignments.some((alignment) => alignment === value)) {
    editor.value?.commands.setTextAlign(value);
  }
  restoreFocusAfterSelect();
}

function setStyleFromSelect(kind: RichTextTokenKind, event: Event) {
  setStyle(kind, selectedOption(event));
  restoreFocusAfterSelect();
}

function setStyle(kind: RichTextTokenKind, value: string, focusEditor = false) {
  const token = value === " " ? null : value;
  if (token !== null && !isStyleValue(kind, token)) return;
  error.value = "";
  const chain = editor.value?.chain();
  if (focusEditor) chain?.focus(undefined, { scrollIntoView: false });
  chain?.setMark("textStyle", { [kind]: token }).removeEmptyTextStyle().run();
}

function applyColor() {
  const value = customColor.value.trim();
  if (isValidHexColor(value)) setStyle("color", value, true);
  else error.value = "invalidColor";
}

function applyLink() {
  const url = href.value.trim();
  if (!isSafeRichTextHref(url)) {
    error.value = "invalidLink";
    return;
  }
  error.value = "";
  editor.value?.chain().focus(undefined, { scrollIntoView: false })
    .setLink({ href: url, target: openInNewTab.value ? "_blank" : null }).run();
}

function unsetLink() {
  editor.value?.chain().focus(undefined, { scrollIntoView: false }).unsetLink().run();
  href.value = "";
  openInNewTab.value = false;
  error.value = "";
}

function finish() {
  if (finished) return;
  finished = true;
  emit("done");
}

function handleFocusOut(event: FocusEvent) {
  if (event.relatedTarget && !root.value?.contains(event.relatedTarget as Node)) finish();
  else if (toolbarRequested && event.relatedTarget === editor.value?.view.dom) {
    toolbarRequested = false;
    positionToolbar();
  }
}

function handlePointerDown(event: PointerEvent) {
  if (!root.value?.contains(event.target as Node)) finish();
}

let ownerDocument: Document | undefined;
onMounted(() => {
  closeButton.value?.focus();
  ownerDocument = root.value?.ownerDocument;
  ownerDocument?.addEventListener("pointerdown", handlePointerDown, true);
  if (ownerDocument?.defaultView?.frameElement) ownerDocument.defaultView.addEventListener("blur", finish);
});
onBeforeUnmount(() => {
  ownerDocument?.removeEventListener("pointerdown", handlePointerDown, true);
  ownerDocument?.defaultView?.removeEventListener("blur", finish);
});
</script>

<style scoped>
.v-craft-rich-text-edit {
  position: relative;
}

.v-craft-rich-text-language {
  display: block;
  margin-bottom: 0.25rem;
  padding: 0.15rem 0.3rem;
  border: 1px solid #767676;
  border-radius: 0.2rem;
  background: #f8f8f8;
  color: #171717;
  font: 0.8rem/1.3 system-ui, sans-serif;
}

.v-craft-rich-text-editor__content :deep(.ProseMirror) {
  position: relative;
  word-wrap: break-word;
  white-space: pre-wrap;
  white-space: break-spaces;
  -webkit-font-variant-ligatures: none;
  font-variant-ligatures: none;
  font-feature-settings: "liga" 0;
}

.v-craft-rich-text-toolbar {
  --toolbar-width: min(26rem, calc(100vw - 12px));
  position: absolute;
  z-index: 10;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.25rem;
  width: var(--toolbar-width);
  padding: 0.35rem;
  border: 1px solid #888;
  border-radius: 0.35rem;
  color: #171717;
  background: #fff;
  color-scheme: light;
  font: 0.8rem/1.3 system-ui, sans-serif;
  box-shadow: 0 0.25rem 0.75rem #0003;
}

.v-craft-rich-text-toolbar :is(button, select, input:not([type="checkbox"])) {
  padding: 0.15rem 0.3rem;
  border: 1px solid #767676;
  border-radius: 0.2rem;
  background: #f8f8f8;
}

.v-craft-rich-text-toolbar button[aria-pressed="true"] {
  border-color: #111;
  background: #111;
  color: #fff;
}

.v-craft-rich-text-fields {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.25rem;
}

.v-craft-rich-text-fields input:not([type="checkbox"]) {
  width: 8rem;
}
</style>
