<script lang="ts">
import { defineComponent, h, inject, type PropType } from "vue";
import { bindableElement } from "@versa-stack/craft-core";
import { renderRichText, resolveRichTextContent, type RichTextDocument, type RichTextTokenResolver, type RichTextTranslations } from "../lib/richText";
import { vCraftRichTextKey } from "./richTextContext";

/**
 * Renders stored rich text on the server and client.
 * Supply the wrapper `tag` and theme `resolveToken` only from trusted host configuration, not stored content.
 */
export default defineComponent({
  name: "CraftRichTextViewer",
  props: {
    content: { type: Object as PropType<RichTextDocument | null>, default: null },
    translations: { type: Object as PropType<RichTextTranslations | null>, default: null },
    locale: { type: String as PropType<string | null>, default: null },
    fallbackLocale: { type: String as PropType<string | null>, default: null },
    tag: { type: String, default: "div" },
    resolveToken: { type: Function as PropType<RichTextTokenResolver>, default: undefined },
    interactiveLinks: { type: Boolean, default: true },
  },
  setup(props) {
    const site = inject(vCraftRichTextKey, undefined);
    return () => h(
      bindableElement(props.tag) ?? "div",
      { class: "v-craft-rich-text" },
      renderRichText(
        resolveRichTextContent(
          props.content,
          props.translations,
          props.locale ?? site?.value.locale,
          props.fallbackLocale ?? site?.value.fallbackLocale,
        ),
        {
          resolveToken: props.resolveToken ?? site?.value.resolveToken,
          interactiveLinks: props.interactiveLinks,
        },
      ),
    );
  },
});
</script>

<style>
.v-craft-rich-text :where(ol, ul) {
  padding-inline-start: 1.5em;
}

.v-craft-rich-text :where(ol) { list-style-type: decimal; }
.v-craft-rich-text :where(ul) { list-style-type: disc; }
.v-craft-rich-text :where(a) { text-decoration: underline; }
.v-craft-rich-text :where(h1, h2, h3, h4, h5, h6) { font-weight: bold; }
.v-craft-rich-text :where(h1) { font-size: 2em; }
.v-craft-rich-text :where(h2) { font-size: 1.5em; }
.v-craft-rich-text :where(h3) { font-size: 1.25em; }
.v-craft-rich-text :where(h4) { font-size: 1.125em; }
.v-craft-rich-text :where(h5) { font-size: 1em; }
.v-craft-rich-text :where(h6) { font-size: 0.875em; }
</style>
