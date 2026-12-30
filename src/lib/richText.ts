import { h, type VNode } from "vue";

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
  | { type: "text"; text: string }
  | { type: "hardBreak" }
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
      attrs: { level: 1 | 2 | 3 | 4 | 5 | 6; textAlign?: RichTextTextAlign | null };
      content?: RichTextInlineNode[];
    }
  | { type: "bulletList"; content?: RichTextListItem[] }
  | { type: "orderedList"; attrs?: { start?: number }; content?: RichTextListItem[] };

export type RichTextDocument = { type: "doc"; content?: RichTextBlockNode[] };
export type RichTextNode = RichTextDocument | RichTextBlockNode | RichTextListItem | RichTextInlineNode;
export type RichTextTokenKind = "color" | "fontFamily" | "fontSize";
export type RichTextTokenResolver = (kind: RichTextTokenKind, token: string) => string | undefined;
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
  if (typeof value !== "string" || !value || value !== value.trim() ||
      value.startsWith("//") || value.includes("\\")) {
    return false;
  }
  for (const char of value) {
    const code = char.charCodeAt(0);
    if (code < 32 || code === 127) return false;
  }
  const firstSegment = value.split(/[/?#]/, 1)[0];
  return !firstSegment.includes(":") || /^(?:https?|mailto|tel):/i.test(firstSegment);
}

export function isValidHexColor(value: unknown): value is string {
  return typeof value === "string" && /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(value);
}

export function isValidThemeToken(value: unknown): value is string {
  return typeof value === "string" && /^[a-z0-9_-]+$/i.test(value);
}

function isHeadingLevel(value: unknown): value is 1 | 2 | 3 | 4 | 5 | 6 {
  return typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 6;
}

function isListStart(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 2_147_483_647;
}

function isTextAlign(value: unknown): value is RichTextTextAlign {
  return typeof value === "string" && alignments.includes(value);
}

function isStyleValue(kind: RichTextTokenKind, value: unknown): value is string {
  return isValidThemeToken(value) || (kind === "color" && isValidHexColor(value));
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
      return !!attrs && isSafeRichTextHref(attrs.href) &&
        (attrs.target == null || typeof attrs.target === "string");
    case "textStyle":
      return !!attrs && styleProperties.every(
        (kind) => attrs[kind] == null || isStyleValue(kind, attrs[kind]),
      );
    default:
      return false;
  }
}

function areNodes(value: unknown, types: readonly string[], depth: number): boolean {
  if (value === undefined) return true;
  if (!Array.isArray(value)) return false;
  if (depth > maxDepth) return value.length === 0;
  return value.every((entry) => {
    const node = asRecord(entry);
    if (!node || typeof node.type !== "string" || !types.includes(node.type)) return false;
    const attrs = asRecord(node.attrs);
    switch (node.type) {
      case "text":
      case "hardBreak":
        return (node.type === "hardBreak" || typeof node.text === "string") &&
          (node.marks === undefined || (Array.isArray(node.marks) && node.marks.every(isMark)));
      case "paragraph":
      case "heading":
        return (node.attrs === undefined || !!attrs) &&
          (node.type === "paragraph" || isHeadingLevel(attrs?.level)) &&
          (attrs?.textAlign == null || isTextAlign(attrs.textAlign)) &&
          areNodes(node.content, inlineTypes, depth + 1);
      case "orderedList":
        return (node.attrs === undefined || !!attrs) &&
          (attrs?.start === undefined || isListStart(attrs.start)) &&
          areNodes(node.content, listItemTypes, depth + 1);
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

export function createEmptyRichTextDocument(): RichTextDocument {
  return { type: "doc", content: [{ type: "paragraph" }] };
}

type RichTextChild = VNode | string;

function renderMarks(
  child: RichTextChild,
  marks: unknown,
  options: RichTextRenderOptions,
): RichTextChild {
  if (!Array.isArray(marks)) return child;
  let linked = false;
  for (const value of marks.slice().reverse()) {
    const mark = asRecord(value);
    const attrs = asRecord(mark?.attrs);
    switch (mark?.type) {
      case "bold":
        child = h("strong", [child]);
        break;
      case "italic":
        child = h("em", [child]);
        break;
      case "underline":
        child = h("u", [child]);
        break;
      case "link":
        if (!linked && isSafeRichTextHref(attrs?.href)) {
          if (options.interactiveLinks === false) {
            child = h("span", { class: "v-craft-rich-text-link", style: { textDecoration: "underline" } }, [child]);
          } else {
            const external = attrs.target === "_blank" ? { target: "_blank", rel: "noopener noreferrer" } : {};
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

function renderNodes(
  value: unknown,
  types: readonly string[],
  options: RichTextRenderOptions,
  depth: number,
): RichTextChild[] {
  if (depth > maxDepth || !Array.isArray(value)) return [];
  const children: RichTextChild[] = [];
  for (const entry of value) {
    const node = asRecord(entry);
    if (!node || typeof node.type !== "string" || !types.includes(node.type)) continue;
    const attrs = asRecord(node.attrs);
    switch (node.type) {
      case "text":
        if (typeof node.text === "string") {
          children.push(renderMarks(node.text.replace(/\r\n?/g, "\n"), node.marks, options));
        }
        break;
      case "hardBreak":
        children.push(renderMarks(h("br"), node.marks, options));
        break;
      case "paragraph":
      case "heading": {
        if (node.type === "heading" && !isHeadingLevel(attrs?.level)) break;
        const tag = node.type === "paragraph" ? "p" : `h${attrs?.level}`;
        const props = isTextAlign(attrs?.textAlign) ? { style: { textAlign: attrs.textAlign } } : null;
        children.push(h(tag, props, renderNodes(node.content, inlineTypes, options, depth + 1)));
        break;
      }
      case "bulletList":
        children.push(h("ul", renderNodes(node.content, listItemTypes, options, depth + 1)));
        break;
      case "orderedList":
        children.push(h("ol", isListStart(attrs?.start) ? { start: attrs.start } : null,
          renderNodes(node.content, listItemTypes, options, depth + 1)));
        break;
      case "listItem":
        children.push(h("li", renderNodes(node.content, blockTypes, options, depth + 1)));
        break;
    }
  }
  return children;
}

/** Renders allowlisted nodes and marks from a stored TipTap document as Vue children. */
export function renderRichText(value: unknown, options: RichTextRenderOptions = {}): RichTextChild[] {
  const doc = asRecord(value);
  return doc?.type === "doc" ? renderNodes(doc.content, blockTypes, options, 1) : [];
}
