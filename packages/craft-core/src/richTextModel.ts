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

export type RichTextInlineNode = (
  { type: "text"; text: string } | { type: "hardBreak" }
) & { marks?: RichTextMark[] };

export type RichTextListItem = { type: "listItem"; content?: RichTextBlockNode[] };

export type RichTextBlockNode =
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

export const blockTypes = ["paragraph", "heading", "bulletList", "orderedList"];
export const inlineTypes = ["text", "hardBreak"];
export const listItemTypes = ["listItem"];
export const alignments = ["left", "center", "right", "justify"];
export const styleProperties = ["color", "fontFamily", "fontSize"] as const;
export const tokenPrefixes = { color: "color", fontFamily: "font", fontSize: "text" };
export const maxDepth = 64;
export function asRecord(value: unknown): Record<string, unknown> | undefined {
  if (typeof value === "object" && value !== null && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
}
