import type { InjectionKey } from "vue";
import type { loadRichTextEditor } from "./lazyRichTextEditor";

export const richTextEditorKey: InjectionKey<{
  currentUuid: () => string;
  load: typeof loadRichTextEditor;
}> = Symbol("richTextEditor");
