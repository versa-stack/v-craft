import { App } from "vue";
import * as components from "./components";
export * from "./blueprints/default";
export * from "./components";
export * from "./components/composable";
export * from "./lib/craftNode";
export * from "./lib/formValues";
export * from "./lib/CraftNodeResolver";
export * from "./lib/mapData";
export * from "./lib/model";
export * from "./lib/renderCraftNodes";
export * from "./lib/richText";
export * from "./resolvers/default";
export {
  createVCraftEditorStore,
  useEditor,
  VCraftEditorStoreKey,
} from "./store/editor";
export type { EditorState, EditorStoreInstanceType } from "./store/editor";
export {
  createVCraftIndicatorStore,
  useIndicator,
  VCraftIndicatorStoreKey,
} from "./store/indicator";
export type { IndicatorState, IndicatorStoreType } from "./store/indicator";

import "./assets/styles.scss";
import { registerApp } from "./store/app";

const install = (app: App) => {
  registerApp(app);
  for (const key in components) {
    app.component(key, components[key]);
  }
};

export const VCraft = { install };
