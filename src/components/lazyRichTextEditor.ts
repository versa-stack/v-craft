import { defineAsyncComponent } from "vue";

export const loadRichTextEditor = () => import("./CraftRichTextEditor.vue").then(({ default: editor }) => editor);
export const CraftRichTextEditor = defineAsyncComponent(loadRichTextEditor);
