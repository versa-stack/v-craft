<script setup>
import Viewer from "./components/demo/editor-app/viewer.vue"
</script>

<DemoContainer>
  <Viewer />
</DemoContainer>


:::details Show Code
<<< @/components/demo/editor-app/viewer.vue
:::

## Rich text viewer

Import `CraftRichTextViewer` from `@versa-stack/v-craft` to render stored rich text on the server or client.

| Prop | Purpose |
| --- | --- |
| `content` | The default `RichTextDocument` or `null`. If no content resolves, the viewer renders an empty wrapper. |
| `translations` | Optional `RichTextTranslations`: a map from locale keys to `RichTextDocument` values. |
| `locale` | Exact locale key to look up in `translations`, such as `fr-CA`. |
| `fallbackLocale` | Exact locale key to try next if the requested translation is missing or invalid. |
| `tag` | Wrapper element, defaults to `div`. Use an element that can contain block content, such as `article`. |
| `resolveToken` | Optional `(kind, token) => string \| undefined` callback. It maps tokens of kind `color`, `fontFamily`, or `fontSize` to CSS values. Return `undefined` to omit the style. |

`tag` and `resolveToken` are trusted host configuration. Never derive either from stored content or untrusted user input.

The viewer skips invalid translation documents and renders `content` if neither locale resolves. Use `resolveRichTextContent(content, translations, locale, fallbackLocale)` for the same lookup in a custom renderer. Use `plainTextToRichText(text, tag?)` to turn plain strings into documents without loading any editor dependencies.

`renderRichText(value, options?)` returns Vue render children without the wrapper and accepts the same optional `resolveToken` in `options`. `createEmptyRichTextDocument()` returns a new document with one empty paragraph.

### Stored format

Rich text is stored as TipTap ProseMirror JSON, for example:

```json
{
  "type": "doc",
  "content": [{ "type": "paragraph", "content": [{ "type": "text", "text": "Hello" }] }]
}
```

- **Nodes:** `doc`, `paragraph`, `heading` (level 1–6), `bulletList`, `orderedList` (optional integer `start` from 1 to 2147483647), `listItem`, `hardBreak`, and `text`. Paragraphs and headings support `left`, `center`, `right`, and `justify` alignment via `attrs.textAlign`.
- **Marks:** `bold`, `italic`, `underline`, `link`, and `textStyle`. Links allow `http:`, `https:`, `mailto:`, `tel:`, and relative URLs, but not protocol-relative URLs. For `textStyle`, colors can be hex values or theme token names; font families and size steps use theme token names. By default, these names resolve to CSS variables `--color-*`, `--font-*`, and `--text-*`, respectively.

Use `isRichTextDocument` to validate the supported document shape, or check individual values with `isSafeRichTextHref`, `isValidHexColor`, and `isValidThemeToken`.

The renderer omits unknown nodes, marks, and attributes and skips branches beyond the nesting limit. It uses Vue render nodes, not `v-html`, and the viewer bundle does not include TipTap or ProseMirror packages.
