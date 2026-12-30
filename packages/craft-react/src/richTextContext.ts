import { createContext, useContext } from "react";
import type { RichTextContext } from "@versa-stack/craft-core";

/**
 * React counterpart of v-craft's `vCraftRichTextKey` injection: the site-wide
 * rich text settings a `CraftNodeTree` provides and `RichTextView` reads.
 */
export const CraftRichTextContext = createContext<RichTextContext>({});

/** The site-wide rich text settings of the nearest `CraftNodeTree` or provider. */
export const useRichTextContext = (): RichTextContext =>
  useContext(CraftRichTextContext);
