import { useEditor, VCraftEditorStoreKey } from "../src/store/editor";
import { useIndicator, VCraftIndicatorStoreKey } from "../src/store/indicator";

/**
 * The default editor and indicator stores, reset, plus a `provide` object a
 * mounted tree can receive so the test and the components share them.
 */
export const freshStores = () => {
  const editor = useEditor();
  editor.$reset();
  const indicator = useIndicator();
  indicator.$reset();
  return {
    editor,
    indicator,
    provide: {
      [VCraftEditorStoreKey]: editor,
      [VCraftIndicatorStoreKey]: indicator,
    },
  };
};
