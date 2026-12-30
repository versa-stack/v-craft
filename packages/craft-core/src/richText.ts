import type { CraftNode } from "./craftNode";

export type RichTextTextAlign = "left" | "center" | "right" | "justify";

export type RichTextMark =
  | { type: "bold" | "italic" | "underline" }
  | { type: "link"; attrs: { href: string; target?: string | null } }
  | {
      type: "textStyle";
      attrs: {
        color?: string | null;
        fontFamily?: string | null;
        fontSize?: string | null;
      };
    };

type RichTextInlineNode = (
  { type: "text"; text: string } | { type: "hardBreak" }
) & { marks?: RichTextMark[] };

type RichTextListItem = { type: "listItem"; content?: RichTextBlockNode[] };

type RichTextBlockNode =
  | {
      type: "paragraph";
      attrs?: { textAlign?: RichTextTextAlign | null };
      content?: RichTextInlineNode[];
    }
  | {
      type: "heading";
      attrs: {
        level: 1 | 2 | 3 | 4 | 5 | 6;
        textAlign?: RichTextTextAlign | null;
      };
      content?: RichTextInlineNode[];
    }
  | { type: "bulletList"; content?: RichTextListItem[] }
  | {
      type: "orderedList";
      attrs?: { start?: number };
      content?: RichTextListItem[];
    };

export type RichTextDocument = { type: "doc"; content?: RichTextBlockNode[] };
export type RichTextTranslations = Record<string, RichTextDocument>;
export const defaultRichTextMessages = {
  edit: "Edit rich text",
  loadError:
    "The rich text editor could not load. Double-click to retry, or press Enter or Space.",
  openError:
    "This rich text could not be opened for editing. The stored content has not changed.",
  textbox: "Rich text",
  toolbar: "Rich text formatting",
  bold: "Bold",
  boldText: "B",
  italic: "Italic",
  italicText: "I",
  underline: "Underline",
  underlineText: "U",
  bulletList: "Bullet list",
  bulletListText: "• List",
  orderedList: "Numbered list",
  orderedListText: "1. List",
  blockFormat: "Block format",
  block: "Block",
  paragraph: "Paragraph",
  heading: "Heading {level}",
  textAlignment: "Text alignment",
  align: "Align",
  left: "left",
  center: "center",
  right: "right",
  justify: "justify",
  color: "Theme color",
  fontFamily: "Font family",
  fontSize: "Font size",
  defaultStyle: "Default",
  customColor: "Custom hex color",
  customColorPlaceholder: "#aabbcc",
  applyColor: "Apply color",
  linkUrl: "Link URL",
  newTab: "New tab",
  applyLink: "Apply link",
  removeLink: "Remove link",
  invalidColor: "Enter a valid hex color.",
  invalidLink: "Enter an HTTP, HTTPS, mailto, tel, or relative URL.",
  nestingError: "This content exceeds the supported rich text nesting.",
  done: "Done",
  language: "Language",
  noText: "no text",
  defaultLanguage: "Default",
  convertToRichText: "Convert to rich text",
  convertToPlainText: "Convert to plain text",
  formattingLostWarning: "All formatting will be lost.",
  confirmConversion: "Convert",
  cancelConversion: "Cancel",
};

export type RichTextEditorMessages = typeof defaultRichTextMessages;
export type RichTextNode =
  RichTextDocument | RichTextBlockNode | RichTextListItem | RichTextInlineNode;
export type RichTextTokenKind = "color" | "fontFamily" | "fontSize";
export type RichTextTokenResolver = (
  kind: RichTextTokenKind,
  token: string,
) => string | undefined;
/**
 * Site-wide rich text settings: language, fallback language, the languages an
 * author may edit, theme tokens and the interface texts. Given once with
 * `app.use(VCraft, { richText })` or as the `richText` prop of a renderer;
 * a property set on a node still wins.
 */
export type RichTextContext = {
  locale?: string | null;
  fallbackLocale?: string | null;
  languages?: readonly string[];
  messages?: Partial<RichTextEditorMessages>;
  colorTokens?: readonly string[];
  fontFamilyTokens?: readonly string[];
  fontSizeTokens?: readonly string[];
  resolveToken?: RichTextTokenResolver;
};
export type RichTextRenderOptions = {
  /** Resolves theme tokens to CSS values. Supply only trusted host configuration. */
  resolveToken?: RichTextTokenResolver;
  interactiveLinks?: boolean;
};

const blockTypes = ["paragraph", "heading", "bulletList", "orderedList"];
const inlineTypes = ["text", "hardBreak"];
const listItemTypes = ["listItem"];
const alignments = ["left", "center", "right", "justify"];
const styleProperties = ["color", "fontFamily", "fontSize"] as const;
const tokenPrefixes = { color: "color", fontFamily: "font", fontSize: "text" };
const maxDepth = 64;

function asRecord(value: unknown): Record<string, unknown> | undefined {
  if (typeof value === "object" && value !== null && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
}

export function isSafeRichTextHref(value: unknown): value is string {
  if (
    typeof value !== "string" ||
    !value ||
    value !== value.trim() ||
    value.startsWith("//") ||
    value.includes("\\")
  ) {
    return false;
  }
  for (const char of value) {
    const code = char.charCodeAt(0);
    if (code < 32 || code === 127) return false;
  }
  const firstSegment = value.split(/[/?#]/, 1)[0];
  return (
    !firstSegment.includes(":") || /^(?:https?|mailto|tel):/i.test(firstSegment)
  );
}

export function isValidHexColor(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(value)
  );
}

export function isValidThemeToken(value: unknown): value is string {
  return typeof value === "string" && /^[a-z0-9_-]+$/i.test(value);
}

function isHeadingLevel(value: unknown): value is 1 | 2 | 3 | 4 | 5 | 6 {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= 1 &&
    value <= 6
  );
}

function isListStart(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= 1 &&
    value <= 2_147_483_647
  );
}

function isTextAlign(value: unknown): value is RichTextTextAlign {
  return typeof value === "string" && alignments.includes(value);
}

function isStyleValue(
  kind: RichTextTokenKind,
  value: unknown,
): value is string {
  return (
    isValidThemeToken(value) || (kind === "color" && isValidHexColor(value))
  );
}

function isMark(value: unknown): value is RichTextMark {
  const mark = asRecord(value);
  const attrs = asRecord(mark?.attrs);
  switch (mark?.type) {
    case "bold":
    case "italic":
    case "underline":
      return true;
    case "link":
      return (
        !!attrs &&
        isSafeRichTextHref(attrs.href) &&
        (attrs.target == null || typeof attrs.target === "string")
      );
    case "textStyle":
      return (
        !!attrs &&
        styleProperties.every(
          (kind) => attrs[kind] == null || isStyleValue(kind, attrs[kind]),
        )
      );
    default:
      return false;
  }
}

function areNodes(
  value: unknown,
  types: readonly string[],
  depth: number,
): boolean {
  if (value === undefined) return true;
  if (!Array.isArray(value)) return false;
  if (depth > maxDepth) return value.length === 0;
  return value.every((entry) => {
    const node = asRecord(entry);
    if (!node || typeof node.type !== "string" || !types.includes(node.type))
      return false;
    const attrs = asRecord(node.attrs);
    switch (node.type) {
      case "text":
      case "hardBreak":
        return (
          (node.type === "hardBreak" || typeof node.text === "string") &&
          (node.marks === undefined ||
            (Array.isArray(node.marks) && node.marks.every(isMark)))
        );
      case "paragraph":
      case "heading":
        return (
          (node.attrs === undefined || !!attrs) &&
          (node.type === "paragraph" || isHeadingLevel(attrs?.level)) &&
          (attrs?.textAlign == null || isTextAlign(attrs.textAlign)) &&
          areNodes(node.content, inlineTypes, depth + 1)
        );
      case "orderedList":
        return (
          (node.attrs === undefined || !!attrs) &&
          (attrs?.start === undefined || isListStart(attrs.start)) &&
          areNodes(node.content, listItemTypes, depth + 1)
        );
      case "bulletList":
        return areNodes(node.content, listItemTypes, depth + 1);
      case "listItem":
        return areNodes(node.content, blockTypes, depth + 1);
      default:
        return false;
    }
  });
}

export function isRichTextDocument(value: unknown): value is RichTextDocument {
  const doc = asRecord(value);
  return doc?.type === "doc" && areNodes(doc.content, blockTypes, 1);
}

export function resolveRichTextContent(
  content: RichTextDocument | null | undefined,
  translations?: RichTextTranslations | null,
  locale?: string | null,
  fallbackLocale?: string | null,
): RichTextDocument | null {
  for (const key of [locale, fallbackLocale]) {
    if (!key || !translations || !Object.hasOwn(translations, key)) continue;
    const translation = translations[key];
    if (isRichTextDocument(translation)) return translation;
  }
  return content ?? null;
}

export function createEmptyRichTextDocument(): RichTextDocument {
  return { type: "doc", content: [{ type: "paragraph" }] };
}

export function plainTextToRichText(
  text: string,
  tag?: string,
): RichTextDocument {
  const normalized = text.replace(/\r\n?/g, "\n");
  if (!normalized.trim()) return createEmptyRichTextDocument();

  const level = Number(tag?.match(/^h([1-6])$/i)?.[1]);
  const blocks = normalized
    .split(/\n(?:[ \t]*\n)+/)
    .filter((block) => block.trim());
  const content = blocks.map((block, index): RichTextBlockNode => {
    const inline: RichTextInlineNode[] = [];
    block.split("\n").forEach((line, lineIndex) => {
      if (lineIndex > 0) inline.push({ type: "hardBreak" });
      if (line) inline.push({ type: "text", text: line });
    });
    if (index === 0 && isHeadingLevel(level))
      return { type: "heading", attrs: { level }, content: inline };
    return { type: "paragraph", content: inline };
  });
  return { type: "doc", content };
}

/**
 * The language a plain text shows: the node's, else the site's, else the
 * fallback, as far as `translations` holds a text for it. Undefined means the
 * node's `content` is shown. Editing goes to the same place.
 */
export function shownTextLocale(
  props: Record<string, unknown> | null | undefined,
  site?: RichTextContext | null,
): string | undefined {
  const translations = asRecord(props?.translations);
  return [
    props?.locale ?? site?.locale,
    props?.fallbackLocale ?? site?.fallbackLocale,
  ].find(
    (key): key is string =>
      typeof key === "string" &&
      !!key &&
      typeof translations?.[key] === "string",
  );
}

/** Merges an outer rich text context with a nearer one; every defined field of `override` wins. */
export function mergeRichTextContext(
  base?: RichTextContext | null,
  override?: RichTextContext | null,
): RichTextContext {
  const defined = Object.fromEntries(
    Object.entries(override ?? {}).filter(([, value]) => value !== undefined),
  ) as RichTextContext;
  const merged: RichTextContext = { ...base, ...defined };
  if (base?.messages || override?.messages) {
    merged.messages = { ...base?.messages, ...override?.messages };
  }
  return merged;
}

function richTextInlineToPlainText(
  nodes: RichTextInlineNode[] | undefined,
): string {
  return (nodes ?? [])
    .map((node) => (node.type === "text" ? node.text : "\n"))
    .join("");
}

function richTextBlockToPlainText(node: RichTextBlockNode): string {
  switch (node.type) {
    case "paragraph":
    case "heading":
      return richTextInlineToPlainText(node.content);
    case "bulletList":
    case "orderedList":
      return (node.content ?? [])
        .map((item) =>
          (item.content ?? []).map(richTextBlockToPlainText).join("\n"),
        )
        .join("\n");
  }
}

/** Flattens a rich text document to plain text: paragraphs split by blank lines, breaks and list items by newlines. */
export function richTextDocumentToPlainText(
  doc: RichTextDocument | null | undefined,
): string {
  return (doc?.content ?? []).map(richTextBlockToPlainText).join("\n\n");
}

export function convertRichTextNodeToSimpleText(node: CraftNode): CraftNode {
  if (node.link || node.componentName !== "CraftComponentRichText") return node;

  const { content, translations, ...props } = node.props ?? {};
  const opening = isRichTextDocument(content)
    ? content.content?.[0]
    : undefined;
  const variants = asRecord(translations);
  const plainTranslations: Record<string, string> = {};
  if (
    variants &&
    (Object.getPrototypeOf(variants) === Object.prototype ||
      Object.getPrototypeOf(variants) === null)
  ) {
    for (const [locale, value] of Object.entries(variants)) {
      if (isRichTextDocument(value)) {
        plainTranslations[locale] = richTextDocumentToPlainText(value);
      } else if (typeof value === "string") {
        plainTranslations[locale] = value;
      }
    }
  }
  return {
    ...node,
    componentName: "CraftComponentSimpleText",
    props: {
      ...props,
      ...(Object.keys(plainTranslations).length
        ? { translations: plainTranslations }
        : {}),
      content: richTextDocumentToPlainText(
        isRichTextDocument(content) ? content : null,
      ),
      componentName:
        opening?.type === "heading" ? `h${opening.attrs.level}` : "p",
    },
  };
}

export function convertSimpleTextNodeToRichText(node: CraftNode): CraftNode {
  if (node.link || node.componentName !== "CraftComponentSimpleText")
    return node;

  const { slotsPropsPropsMap, ...metadata } = node;
  const { componentName, content, translations, ...props } = node.props ?? {};
  const tag = typeof componentName === "string" ? componentName : undefined;
  const variants = asRecord(translations);
  const localizedContent: [string, RichTextDocument][] = [];
  if (
    variants &&
    (Object.getPrototypeOf(variants) === Object.prototype ||
      Object.getPrototypeOf(variants) === null)
  ) {
    for (const [locale, value] of Object.entries(variants)) {
      if (typeof value === "string")
        localizedContent.push([locale, plainTextToRichText(value, tag)]);
      else if (isRichTextDocument(value))
        localizedContent.push([locale, value]);
    }
    props.translations = Object.fromEntries(localizedContent);
  }
  const slotBindings = Object.fromEntries(
    Object.entries(slotsPropsPropsMap ?? {}).flatMap(([slot, fieldMap]) => {
      const fields = Object.entries(fieldMap).filter(([path]) => {
        const target = path
          .replace(/^\$\.?/, "")
          .split(/\.|\[|\]/)
          .find(Boolean);
        return target !== "content" && target !== "componentName";
      });
      return fields.length ? [[slot, Object.fromEntries(fields)] as const] : [];
    }),
  );
  return {
    ...metadata,
    ...(Object.keys(slotBindings).length
      ? { slotsPropsPropsMap: slotBindings }
      : {}),
    componentName: "CraftComponentRichText",
    props: {
      ...props,
      content: plainTextToRichText(
        typeof content === "string" ? content : "",
        tag,
      ),
    },
  };
}

/**
 * Builds one element of the host framework for a rich text node —
 * `(tag, props, children)` like `h` or `createElement`. This keeps the
 * allowlist walk in one place; each renderer only adapts its own `h`.
 */
export type RichTextElementFactory<T> = (
  type: string,
  props: Record<string, unknown> | null,
  children: (T | string)[],
) => T;

type RichTextChild<T> = T | string;

function renderMarks<T>(
  child: RichTextChild<T>,
  marks: unknown,
  options: RichTextRenderOptions,
  h: RichTextElementFactory<T>,
): RichTextChild<T> {
  if (!Array.isArray(marks)) return child;
  let linked = false;
  for (const value of marks.slice().reverse()) {
    const mark = asRecord(value);
    const attrs = asRecord(mark?.attrs);
    switch (mark?.type) {
      case "bold":
        child = h("strong", null, [child]);
        break;
      case "italic":
        child = h("em", null, [child]);
        break;
      case "underline":
        child = h("u", null, [child]);
        break;
      case "link":
        if (!linked && isSafeRichTextHref(attrs?.href)) {
          if (options.interactiveLinks === false) {
            child = h(
              "span",
              {
                class: "v-craft-rich-text-link",
                style: { textDecoration: "underline" },
              },
              [child],
            );
          } else {
            const external =
              attrs.target === "_blank"
                ? { target: "_blank", rel: "noopener noreferrer" }
                : {};
            child = h("a", { href: attrs.href, ...external }, [child]);
          }
          linked = true;
        }
        break;
      case "textStyle": {
        const style: Partial<Record<RichTextTokenKind, string>> = {};
        for (const kind of styleProperties) {
          const value = attrs?.[kind];
          if (!isStyleValue(kind, value)) continue;
          const resolved = isValidHexColor(value)
            ? value
            : options.resolveToken
              ? options.resolveToken(kind, value)
              : `var(--${tokenPrefixes[kind]}-${value})`;
          if (resolved) style[kind] = resolved;
        }
        if (Object.keys(style).length) child = h("span", { style }, [child]);
        break;
      }
    }
  }
  return child;
}

function renderNodes<T>(
  value: unknown,
  types: readonly string[],
  options: RichTextRenderOptions,
  depth: number,
  h: RichTextElementFactory<T>,
): RichTextChild<T>[] {
  if (depth > maxDepth || !Array.isArray(value)) return [];
  const children: RichTextChild<T>[] = [];
  for (const entry of value) {
    const node = asRecord(entry);
    if (!node || typeof node.type !== "string" || !types.includes(node.type))
      continue;
    const attrs = asRecord(node.attrs);
    switch (node.type) {
      case "text":
        if (typeof node.text === "string") {
          children.push(
            renderMarks(
              node.text.replace(/\r\n?/g, "\n"),
              node.marks,
              options,
              h,
            ),
          );
        }
        break;
      case "hardBreak":
        children.push(renderMarks(h("br", null, []), node.marks, options, h));
        break;
      case "paragraph":
      case "heading": {
        if (node.type === "heading" && !isHeadingLevel(attrs?.level)) break;
        const tag = node.type === "paragraph" ? "p" : `h${attrs?.level}`;
        const props = isTextAlign(attrs?.textAlign)
          ? { style: { textAlign: attrs.textAlign } }
          : null;
        children.push(
          h(
            tag,
            props,
            renderNodes(node.content, inlineTypes, options, depth + 1, h),
          ),
        );
        break;
      }
      case "bulletList":
        children.push(
          h(
            "ul",
            null,
            renderNodes(node.content, listItemTypes, options, depth + 1, h),
          ),
        );
        break;
      case "orderedList":
        children.push(
          h(
            "ol",
            isListStart(attrs?.start) ? { start: attrs.start } : null,
            renderNodes(node.content, listItemTypes, options, depth + 1, h),
          ),
        );
        break;
      case "listItem":
        children.push(
          h(
            "li",
            null,
            renderNodes(node.content, blockTypes, options, depth + 1, h),
          ),
        );
        break;
    }
  }
  return children;
}

/**
 * Renders allowlisted nodes and marks from a stored TipTap document through
 * the framework's element factory. `renderRichText` in v-craft and
 * `RichTextView` in craft-react are thin adapters over this walk.
 */
export function renderRichTextChildren<T>(
  value: unknown,
  options: RichTextRenderOptions,
  h: RichTextElementFactory<T>,
): RichTextChild<T>[] {
  const doc = asRecord(value);
  return doc?.type === "doc"
    ? renderNodes(doc.content, blockTypes, options, 1, h)
    : [];
}
