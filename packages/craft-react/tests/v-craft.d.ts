// Test-only shim: the parity spec renders the same tree through the real Vue
// renderer, resolved by the root vitest alias at runtime.
declare module "@versa-stack/v-craft" {
  import type { Component, VNode } from "vue";
  export type CraftNodeResolverMap =
    import("@versa-stack/craft-core").CraftNodeResolverMap;
  // The docs demo writes nodes before buildCraftNodeTree adds uuid and slots;
  // its own loose shape is not what the renderer consumes.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  export type CraftNode = any;
  export const defaultResolvers: Record<string, unknown>;
  export const CraftCanvas: Component;
  export const CraftComponentRichText: Component;
  export const CraftComponentSimpleText: Component;
  export const CraftStaticRenderer: Component;
  export const renderCraftNodesToVNodes: (
    nodes: CraftNode[],
    options: {
      resolverMap: CraftNodeResolverMap;
      componentRegistry?: Record<string, unknown>;
      nodeDataMap?: Record<
        string,
        import("@versa-stack/craft-core").CraftNodeDatasource | null
      >;
      eventsContext?: Record<string, unknown>;
    },
  ) => VNode[];
}

declare module "*.vue" {
  import type { Component } from "vue";
  const component: Component;
  export default component;
}
