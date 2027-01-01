import { type FormKitSchemaDefinition } from "@formkit/core";
import { markRaw, type Component } from "vue";
import {
  CraftNodeResolver as CoreCraftNodeResolver,
  type CraftNodeComponentMap as CoreCraftNodeComponentMap,
  type ResolveComponentHook as CoreResolveComponentHook,
} from "@versa-stack/craft-core";

export type { ResolvePropertyValueHook } from "@versa-stack/craft-core";

export type CraftNodeComponentMap<
  T extends FormKitSchemaDefinition = FormKitSchemaDefinition,
> = CoreCraftNodeComponentMap<T, Component>;

export type CraftNodeResolverMap<
  T extends FormKitSchemaDefinition = FormKitSchemaDefinition,
> = Record<string, CraftNodeComponentMap<T>>;

export type ResolveComponentHook = CoreResolveComponentHook<Component>;

export class CraftNodeResolver<
  T extends FormKitSchemaDefinition = FormKitSchemaDefinition,
> extends CoreCraftNodeResolver<T, Component> {
  constructor(resolverMap: Record<string, CraftNodeComponentMap<T>> = {}) {
    super(resolverMap);
    return markRaw(this) as this;
  }

}

export default CraftNodeResolver;
