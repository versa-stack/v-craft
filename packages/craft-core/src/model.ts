import { CraftNodeResolver, CraftNodeResolverMap } from "./CraftNodeResolver";
import { CraftLinkResolver, CraftNode } from "./craftNode";

export type CraftBlueprintData = {
  label: string;
  component: string;
  props: Record<string, any>;
};

export type BlueprintsLibrary = {
  metadata?: BlueprintsMetadata;
  groups: BlueprintGroup[];
};

export type BlueprintGroup = {
  label: string;
  metadata: BlueprintsMetadata;
  blueprints: Blueprints;
};

export type BlueprintsMetadata = {
  name: string;
  description?: string;
  help?: string;
};

export type Blueprints = Record<string, Blueprint>;

export type Blueprint = Omit<CraftNode, "parentUuid" | "uuid"> & {
  label?: string;
  slots: Record<string, Blueprint[]>;
};

export type CraftEditorConfig<T = unknown, C = unknown> = {
  blueprintsLibrary: BlueprintsLibrary;
  resolverMap?: CraftNodeResolverMap<T, C>;
  resolver?: CraftNodeResolver<T, C>;
  resolveLink?: CraftLinkResolver;
};

export type CraftDataPatch<V = any, D = any> = {
  defaultValue?: D;
  fromPath: string;
  patchSource: "mapPathResult" | "value" | "child";
  toPath: string;
  type: "single" | "list";
  value?: V;
};

export type CraftDataWrapperPropMap<V = any, D = any> = {
  fromPath: string;
  patches: CraftDataPatch<V, D>[];
  type: "single" | "list";
};
