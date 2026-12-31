import type { Component } from "vue";
import CraftCanvas from "../components/CraftCanvas.vue";
import CraftComponentRichText from "../components/CraftComponentRichText.vue";
import CraftComponentSimpleText from "../components/CraftComponentSimpleText.vue";

let builtins: Record<string, Component> | undefined;

/**
 * The component a stored name from the library itself means, so node content
 * renders without `app.use(VCraft)` or a resolver `component`. Lazy because
 * these modules sit in an import cycle with the resolvers calling this: the
 * map is filled on first render, when every binding is set.
 */
export const builtinComponent = (name: unknown): Component | undefined => {
  builtins ??= {
    CraftCanvas,
    CraftComponentRichText,
    CraftComponentSimpleText,
  };
  return typeof name === "string" ? builtins[name] : undefined;
};
