import type { CraftNode } from "./craftNode";
import {
  asRecord,
  type RichTextBlockNode,
  type RichTextContext,
  type RichTextDocument,
  type RichTextInlineNode,
  type RichTextTranslations,
} from "./richTextModel";
import { isHeadingLevel, isRichTextDocument } from "./richTextValidate";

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
