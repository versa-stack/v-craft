// Test-only shim: the parity spec renders the same tree through the real Vue
// renderer, resolved by the root vitest alias at runtime.
declare module "@versa-stack/v-craft" {
  import type { Component } from "vue";
  export const CraftComponentRichText: Component;
  export const CraftStaticRenderer: Component;
}
