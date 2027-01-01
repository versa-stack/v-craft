import {
  computed,
  ComputedRef,
  defineAsyncComponent,
  inject,
  MaybeRefOrGetter,
  Ref,
} from "vue";
import type { Component } from "vue";
import { storedName } from "@versa-stack/craft-core";
import { CraftNode } from "../../lib/craftNode";
import { FormKitSchemaDefinition } from '@formkit/core';
import CraftNodeResolver, {
  CraftNodeComponentMap,
} from "../../lib/CraftNodeResolver";
import {
  CraftNodePropsContext,
  useResolveCraftNodeProps,
} from "./useResolveCraftNodeProps";

const resolveComponent = (
  resolver: CraftNodeResolver<any> | undefined,
  craftNode: CraftNode
): string | Component => {
  // Components come from the site's resolver only; a name alone is an element.
  if (!resolver) return storedName(craftNode.componentName);

  let resolvedComponent = resolver.resolveComponent(craftNode);

  if (!resolvedComponent) {
    // A canvas naming an element renders with its own entry's component.
    const resolvedNode = resolver.resolve(craftNode.componentName);
    resolvedComponent = resolvedNode?.component;
    if (!resolvedComponent) return storedName(resolvedNode?.componentName || craftNode.componentName);
  }

  if (typeof resolvedComponent === "string") return resolvedComponent;

  if (
    typeof resolvedComponent === "function" &&
    !("setup" in resolvedComponent) &&
    !("render" in resolvedComponent)
  ) {
    return defineAsyncComponent(resolvedComponent as () => Promise<Component>);
  }

  return resolvedComponent;
};

export const useResolveCraftNode = <T extends FormKitSchemaDefinition = FormKitSchemaDefinition>(
  craftNode: Ref<CraftNode>,
  context: MaybeRefOrGetter<CraftNodePropsContext> = {}
) => {
  const resolver = inject<ComputedRef<CraftNodeResolver<T>>>("resolver")!;
  const resolvedNode = computed(() => {
    if (!resolver || !craftNode?.value) return {} as CraftNodeComponentMap<T>;
    return resolver.value.resolve(
      craftNode.value.componentName
    ) as CraftNodeComponentMap<T>;
  });

  const defaultProps = computed(() => resolvedNode.value?.defaultProps || {});

  const componentToRender = computed(() =>
    resolveComponent(resolver?.value, craftNode.value)
  );

  const { props: contextProps } = useResolveCraftNodeProps(
    craftNode,
    context,
    () => resolver?.value,
  );

  // Stored and mapped values only: `defaultProps` are the host's and are merged after the prop rule.
  const props = computed(() => ({
    ...craftNode.value?.props,
    ...contextProps.value,
  }));

  /** The entry of what is rendered: for a canvas, of the name it gives. */
  const entry = computed(() => (craftNode.value ? resolver?.value.resolveNode(craftNode.value) : undefined));

  return {
    resolvedNode,
    resolver,
    defaultProps,
    componentToRender,
    props,
    entry,
  };
};
