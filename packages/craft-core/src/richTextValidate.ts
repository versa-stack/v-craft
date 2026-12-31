import {
  alignments,
  asRecord,
  blockTypes,
  inlineTypes,
  listItemTypes,
  maxDepth,
  styleProperties,
  type RichTextMark,
  type RichTextDocument,
  type RichTextTextAlign,
  type RichTextTokenKind,
} from "./richTextModel";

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

export function isHeadingLevel(value: unknown): value is 1 | 2 | 3 | 4 | 5 | 6 {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= 1 &&
    value <= 6
  );
}

export function isListStart(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= 1 &&
    value <= 2_147_483_647
  );
}

export function isTextAlign(value: unknown): value is RichTextTextAlign {
  return typeof value === "string" && alignments.includes(value);
}

export function isStyleValue(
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
