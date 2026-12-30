import { HTMLAttributes, StyleValue } from "vue";
import { FormKitSchemaDefinition } from '@formkit/core';
import type { Component } from "vue";
import type { CraftEditorConfig as CoreCraftEditorConfig } from "@versa-stack/craft-core";

export type {
  Blueprint,
  BlueprintGroup,
  Blueprints,
  BlueprintsLibrary,
  BlueprintsMetadata,
  CraftBlueprintData,
  CraftDataPatch,
  CraftDataWrapperPropMap,
} from "@versa-stack/craft-core";

export type CraftEditorConfig<T extends FormKitSchemaDefinition = FormKitSchemaDefinition> =
  CoreCraftEditorConfig<T, Component>;

export type CraftNodeIFrameProps = {
  iframeClass?: HTMLAttributes["class"];
  iframeStyle?: StyleValue;
  inheritStyles?: boolean;
  styleSheets?: string[];
  styles?: string[];
  iframeId?: string;
};


export type CraftFrameIFrameProps = CraftNodeIFrameProps & {
  wrapperClass?: HTMLAttributes["class"];
  wrapperStyle?: StyleValue;
}
