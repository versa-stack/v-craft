import {
  createVCraftEditorStore,
  useEditor,
  VCraftEditorStoreKey,
} from "../src/store/editor";
import {
  createVCraftIndicatorStore,
  useIndicator,
  VCraftIndicatorStoreKey,
} from "../src/store/indicator";

/**
 * Fresh editor and indicator stores — never the default ones a stray
 * `useEditor()`/`useIndicator()` outside setup would find — plus a `provide`
 * object a mounted tree can receive so the test and the components share them.
 */
export const freshStores = () => {
  const editor = createVCraftEditorStore();
  const indicator = createVCraftIndicatorStore();
  if (editor === useEditor() || indicator === useIndicator()) {
    throw new Error("freshStores must not return the default stores");
  }
  return {
    editor,
    indicator,
    provide: {
      [VCraftEditorStoreKey]: editor,
      [VCraftIndicatorStoreKey]: indicator,
    },
  };
};
