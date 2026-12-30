import type { ComputedRef, InjectionKey } from "vue";
import type { RichTextContext } from "../lib/richText";

/**
 * The site-wide rich text context. `VCraft.install` provides it from
 * `app.use(VCraft, { richText })`; `CraftEditor`, `CraftFrame` and
 * `CraftStaticRenderer` merge their `richText` prop over the outer context.
 */
export const vCraftRichTextKey: InjectionKey<ComputedRef<RichTextContext>> =
  Symbol("vCraftRichText");
