<script lang="ts">
import { defineComponent, h, type PropType } from "vue";
import { renderRichText, type RichTextDocument, type RichTextTokenResolver } from "../lib/richText";

/**
 * Renders stored rich text on the server and client.
 * Supply the wrapper `tag` and theme `resolveToken` only from trusted host configuration, not stored content.
 */
export default defineComponent({
  name: "CraftRichTextViewer",
  props: {
    content: { type: Object as PropType<RichTextDocument | null>, default: null },
    tag: { type: String, default: "div" },
    resolveToken: { type: Function as PropType<RichTextTokenResolver>, default: undefined },
  },
  setup(props) {
    return () => h(
      props.tag,
      { class: "v-craft-rich-text" },
      renderRichText(props.content, { resolveToken: props.resolveToken }),
    );
  },
});
</script>
