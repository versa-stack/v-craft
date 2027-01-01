# Parity fixtures

Page trees with the HTML every renderer must produce for them. `<name>.json` is
the input, `<name>.html` the normalised output of the Vue renderer, and
`index.json` lists the names.

## Use them

The files ship with the package. Install it as a dev dependency, then:

```js
import { readFileSync } from "node:fs";

const fixtures = "@versa-stack/craft-core/fixtures"; // the only use of the name
const dir = new URL(".", import.meta.resolve(`${fixtures}/index.json`));
const { normalize } = await import(`${fixtures}/normalize.js`);
const read = (file) => readFileSync(new URL(file, dir), "utf-8");

for (const name of JSON.parse(read("index.json"))) {
  const html = await renderWithYourRenderer(JSON.parse(read(`${name}.json`)));
  expect(normalize(html)).toBe(read(`${name}.html`).trimEnd());
}
```

Whitespace counts only where a browser shows it. A space at the end of an inline
element is compared when text follows, so `<strong>Hello </strong>world` differs
from `<strong>Hello</strong>world`. Whitespace between block elements and at the
end of a block is ignored. Trailing whitespace in `white-space: pre-wrap` blocks
is ignored too, though a browser shows it.

`normalize` does not compare text outside any element at the top level, nor
spaces inside a `style` value. `normalize` needs a DOM (`document`). Under Vite, where `import.meta.resolve`
is unavailable, load the files with `import.meta.glob`.

## Input

| Key | Meaning |
|---|---|
| `nodes` | the page tree |
| `nodeDataMap` | datasources by node uuid |
| `richText` | site context; `tokens[kind][token]` stands for `resolveToken` |
| `renderer` | `"nodes"`: render without requiring a resolver entry per node, so unknown names become elements |

## Components to provide

Register these under the same names, with this markup:

| Name | Slots | Markup |
|---|---|---|
| `TwoColumns` | `header`, `default`, `aside` | `<section class="cols"><header>{title}{header}</header><div class="main">{default}</div><aside>{aside}</aside></section>` |
| `PlainText` | | element `componentName` (default `p`) holding `content` |
| `CraftComponentSimpleText` | | element `componentName` (default `div`) with class `pre-wrap`, holding `translations[locale]`, else `content` |
| `CraftComponentRichText` | | `<div>` around the rich text view (itself `<div class="v-craft-rich-text">`) |
| `CraftContainerExample` | `header`, `body` | `<div class="my-4 flex flex-col gap-6 shadow-md"><header class="border-b border-slate-200 pb-4 mb-4 font-semibold min-h-8">{header}</header><main class="min-h-16">{body}</main></div>` |
| `CraftListExample` | `default`, receives `item` and `index` | `<ul class="craft-list-example">` with one `<li>` per item |

`CraftListExample` renders three items titled `First item`, `Second item` and
`Third item`. `CraftCanvas` renders the element or component its
`props.componentName` names. `main`, `div`, `footer`, `ul` and `li` are plain
elements.

The shown locale is the node's `locale`, else the site's, falling back to
`fallbackLocale`.

## Regenerate

Edit or add a `.json` file, list it in `index.json`, then run against a
[v-craft](https://github.com/versa-stack/v-craft) checkout of `develop` that has
had `npm ci`:

```sh
scripts/generate-fixtures.sh ../v-craft
```

A changed `.html` file changes the contract for every renderer. The current files
come from v-craft commit `6d9f4ac`.
