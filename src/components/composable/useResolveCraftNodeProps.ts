import { computed, ComputedRef, MaybeRefOrGetter, toValue } from "vue";
import { CraftNode } from "../../lib/craftNode";
import {
  CraftNodePropsContext,
  resolveNodeContextProps,
} from "@versa-stack/craft-core";
import type CraftNodeResolver from "../../lib/CraftNodeResolver";

export type { CraftNodePropsContext };

export const useResolveCraftNodeProps = (
  node: MaybeRefOrGetter<CraftNode>,
  context: MaybeRefOrGetter<CraftNodePropsContext> = {},
  resolver?: MaybeRefOrGetter<CraftNodeResolver<any> | undefined>,
): { props: ComputedRef<Record<string, unknown>> } => {
  const props = computed(() =>
    resolveNodeContextProps(
      toValue(node),
      toValue(context) || {},
      toValue(resolver),
    ),
  );
  return { props };
};
