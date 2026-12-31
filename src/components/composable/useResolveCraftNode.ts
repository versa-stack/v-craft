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
import { builtinComponent } from "../../lib/builtinComponents";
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
  // A name the library ships resolves to its component, registered or not;
  // any other stays a name for global resolution or a plain element.
  const byStoredName = (name: unknown): string | Component =>
    builtinComponent(name) ?? storedName(name);

  if (!resolver) {
    return byStoredName(craftNode.componentName);
  }

  const resolvedComponent = resolver.resolveComponent(craftNode);

  if (!resolvedComponent) {
    const resolvedNode = resolver.resolve(craftNode.componentName);
    return byStoredName(
      resolvedNode?.componentName || craftNode.componentName
    );
  }

  if (typeof resolvedComponent === "string") {
    return byStoredName(resolvedComponent);
  }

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

  const props = computed(() => ({
    ...defaultProps.value,
    ...craftNode.value?.props,
    ...contextProps.value,
  }));

  return {
    resolvedNode,
    resolver,
    defaultProps,
    componentToRender,
    props,
  };
};
