export {
  createEmptyRichTextDocument,
  convertRichTextNodeToSimpleText,
  convertSimpleTextNodeToRichText,
  defaultRichTextMessages,
  isRichTextDocument,
  isSafeRichTextHref,
  isValidHexColor,
  isValidThemeToken,
  mergeRichTextContext,
  plainTextToRichText,
  renderRichTextChildren,
  resolveRichTextContent,
  richTextDocumentToPlainText,
  shownTextLocale,
} from "@versa-stack/craft-core";
export type {
  RichTextContext,
  RichTextDocument,
  RichTextEditorMessages,
  RichTextMark,
  RichTextNode,
  RichTextRenderOptions,
  RichTextTextAlign,
  RichTextTokenKind,
  RichTextTokenResolver,
  RichTextTranslations,
} from "@versa-stack/craft-core";

import { h, type VNode } from "vue";
import {
  renderRichTextChildren,
  type RichTextRenderOptions,
} from "@versa-stack/craft-core";

/** Renders allowlisted nodes and marks from a stored TipTap document as Vue children. */
export function renderRichText(
  value: unknown,
  options: RichTextRenderOptions = {},
): (VNode | string)[] {
  return renderRichTextChildren<VNode>(
    value,
    options,
    (type, props, children) =>
      props ? h(type, props, children) : h(type, children),
  );
}
