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
import { CraftNode, craftNodeIsCanvas } from "../../lib/craftNode";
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

  const props = computed(() => {
    const merged: Record<string, unknown> = {
      ...defaultProps.value,
      ...craftNode.value?.props,
      ...contextProps.value,
    };
    // A canvas rendered as the component it names has no use for the name.
    const named = craftNode.value && craftNodeIsCanvas(craftNode.value) && resolver?.value.resolve(craftNode.value.props.componentName);
    if (named && named.component) delete merged.componentName;
    return merged;
  });

  return {
    resolvedNode,
    resolver,
    defaultProps,
    componentToRender,
    props,
  };
};
