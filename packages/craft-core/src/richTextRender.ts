import {
  asRecord,
  blockTypes,
  inlineTypes,
  listItemTypes,
  maxDepth,
  styleProperties,
  tokenPrefixes,
  type RichTextTokenKind,
} from "./richTextModel";
import {
  isHeadingLevel,
  isListStart,
  isSafeRichTextHref,
  isStyleValue,
  isTextAlign,
  isValidHexColor,
} from "./richTextValidate";
import type { RichTextRenderOptions } from "./richTextModel";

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
