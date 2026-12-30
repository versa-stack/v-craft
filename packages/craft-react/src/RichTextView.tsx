import { createElement, type ComponentType, type ReactNode } from "react";
import { useRichTextContext } from "./richTextContext";
import {
  renderRichTextChildren,
  resolveRichTextContent,
  type RichTextDocument,
  type RichTextTokenResolver,
  type RichTextTranslations,
} from "@versa-stack/craft-core";

export type RichTextViewProps = {
  content?: RichTextDocument | null;
  translations?: RichTextTranslations | null;
  locale?: string | null;
  fallbackLocale?: string | null;
  /** The wrapper element, `div` by default. */
  tag?: string;
  /** Resolve theme tokens to CSS values — supply only trusted host configuration. */
  resolveToken?: RichTextTokenResolver;
  /** `false` renders links as inert underlined spans. */
  interactiveLinks?: boolean;
};

const reactElement = (
  type: string,
  props: Record<string, unknown> | null,
  children: (ReactNode | string)[],
): ReactNode => {
  const { class: className, ...rest } = props || {};
  return createElement(
    type,
    className ? { ...rest, className } : rest,
    ...children,
  );
};

/** Renders a stored rich text document — the React counterpart of `CraftRichTextViewer`. */
export const RichTextView: ComponentType<RichTextViewProps> = (props) => {
  // A prop set on the node wins over the site context a CraftNodeTree provides.
  const site = useRichTextContext();
  return createElement(
    props.tag || "div",
    { className: "v-craft-rich-text" },
    ...renderRichTextChildren<ReactNode>(
      resolveRichTextContent(
        props.content,
        props.translations,
        props.locale ?? site.locale,
        props.fallbackLocale ?? site.fallbackLocale,
      ),
      {
        resolveToken: props.resolveToken ?? site.resolveToken,
        interactiveLinks: props.interactiveLinks,
      },
      reactElement,
    ),
  );
};
