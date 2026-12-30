import { App, computed } from "vue";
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
import { vCraftRichTextKey } from "./components/richTextContext";
import { registerApp } from "./store/app";
import type { RichTextContext } from "./lib/richText";

export { vCraftRichTextKey } from "./components/richTextContext";

export type VCraftOptions = {
  /** Site-wide rich text language, theme and interface texts. */
  richText?: RichTextContext;
};

const install = (app: App, options: VCraftOptions = {}) => {
  registerApp(app);
  if (typeof app.provide === "function") {
    app.provide(vCraftRichTextKey, computed(() => options.richText ?? {}));
  }
  for (const key in components) {
    app.component(key, components[key]);
  }
};

export const VCraft = { install };
