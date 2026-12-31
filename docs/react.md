# React renderer

`@versa-stack/craft-react` renders a v-craft page tree in a React app — on the server with `renderToString` and in the browser, without Vue. It shares the page model, data binding, visibility rules, event dispatch and the rich-text walk with the Vue renderer through `@versa-stack/craft-core`.

The visible editor — canvas, panels, drag handles — is not part of the package. The editor's state hooks are; see [Editor state](#editor-state) below.

## Install

```bash
npm install @versa-stack/craft-react @versa-stack/craft-core react react-dom
```

`react` and `react-dom` (18 or later) are peer dependencies.

## Render a page tree

Pass the root nodes, a `CraftNodeResolver` map whose `component` entries are React components, and optionally resolved data:

```tsx [app/Page.tsx]
import { CraftNodeTree } from "@versa-stack/craft-react";

const resolverMap = {
  text: { componentName: "PlainText", component: PlainText },
  columns: {
    componentName: "TwoColumns",
    component: TwoColumns,
    slots: ["header", "default", "aside"],
  },
};

<CraftNodeTree
  nodes={page.nodes}
  resolverMap={resolverMap}
  nodeDataMap={data}
/>;
```

Each node renders with `createElement` and the same rules as the Vue static renderer:

- **Named slots** arrive as a prop of that name; the default slot arrives as `children`. An empty named slot is not passed. A slot the resolved component declares `slotsProps` for — a scoped slot — arrives as a function the component calls with its slot props and renders the return of, so bindings through `slotsPropsPropsMap` resolve like in Vue.
- **Merged props** are `defaultProps` of the resolved component, then the node's `props`, then values bound through `slotsPropsPropsMap` and the context — the last wins.
- **Data binding** repeats a slot's children once per entry of the node's datasource (`nodeDataMap` by uuid, or `dataItems` against `context.data`). Build `nodeDataMap` values with craft-core's `mapData`; each entry reaches the child's context as `data`.
- **Visibility** drops a node with `visible: false` and its subtree.
- **Unknown components** render nothing; the rest of the page renders.
- **Events** call `eventsContext.dispatch` — see below.

## Events

A node's `interactions` become React props named `on<Event>`: `click` arrives as `onClick`, `keydown` as `onKeyDown`, `dblclick` as `onDoubleClick`; a name a component emits itself keeps the `on` + PascalCase rule, so `update:modelValue` arrives as `onUpdateModelValue`. Each fire calls `eventsContext.dispatch(node, eventName, args, data, runtime)` — the same contract the Vue renderer uses. A returned Promise marks the node busy: it carries `aria-busy="true"` and ignores repeat fires until the Promise settles. `runtime` offers `getNodes`, `getNode`, `nodeValues`, `setNodeProps`, `setSelfProps`, `state`, `getData` and `formValues`.

A field keeps what was typed until the host changes its props — the field's value reaches `nodeValues` and `formValues` like in the Vue renderer.

## Rich text

`RichTextView` renders a stored `RichTextDocument` — the counterpart of `CraftRichTextViewer`:

```tsx
<RichTextView
  content={node.props.content}
  translations={node.props.translations}
  locale="de"
  fallbackLocale="en"
/>
```

It resolves the locale against `translations`, falls back to `fallbackLocale`, then `content`. `tag` sets the wrapper element (`div` by default), `resolveToken` resolves theme tokens to CSS values, and `interactiveLinks={false}` renders links as inert underlined spans.

## Site context

`CraftNodeTree`'s `richText` prop carries the site-wide `RichTextContext` — language, colours, fonts — the same object the Vue renderers take:

```tsx
<CraftNodeTree
  nodes={page.nodes}
  resolverMap={resolverMap}
  richText={{
    locale: "de",
    fallbackLocale: "en",
    resolveToken: (kind, token) => theme[kind]?.[token],
  }}
/>
```

`RichTextView` reads it for `locale`, `fallbackLocale` and `resolveToken`; a prop set on the node still wins, as in Vue. The prop merges over an outer `CraftRichTextContext` provider — `useRichTextContext()` gives a React text component the same settings the Vue components get from `vCraftRichTextKey`, and craft-core's `shownTextLocale` picks the language a plain-text node shows:

```tsx
const SimpleText = (props) => {
  const site = useRichTextContext();
  const shown = shownTextLocale(props, site);
  const text = (shown && props.translations?.[shown]) || props.content;
  const tag = bindableElement(props.componentName);
  return tag ? createElement(tag, null, text) : text;
};
```

## React-specific rules

A few props mean something different to React than to Vue:

- **`style`** must be an object, not a string — a `style` string prop throws during render.
- **`class`** needs mapping to `className` by the host component — the renderer passes props through unchanged.
- **Linked nodes** (`craftNode.link`) are not followed — the same `CraftStaticRenderer` shows; `CraftNodeViewer` does follow them.
- **Only bindable props reach an element**, exactly as the static-renderer docs list: no `innerHTML`-family props, no `on…` name that is not a function, no `.`/`^` prefixes, `text` never, and URLs limited to `http`, `https`, `mailto`, `tel` and relative (plus `blob:` and image `data:` for `img src`/`video poster`). Components get the same gate without an element name — React has no prop declarations to exempt.
- **Element names** from stored content become elements only through craft-core's `bindableElement`: a refused name (`script`, `base`, `meta`, `link`, `style`, or anything that is not a plain tag name) renders the node's children and no element. A component that turns a prop into an element — like the `componentName` of a canvas or simple text — applies `bindableElement` itself.

## Editor state

`CraftEditorProvider` holds one editor store and one drop-indicator store — the same plain stores craft-core builds and the Vue layer uses. Two providers on a page never share state, and neither do two server requests.

`useEditor()` returns the store itself and re-renders on every change; `useEditor(selector)` re-renders only when the selection changes:

```tsx
import { CraftEditorProvider, useEditor } from "@versa-stack/craft-react";

const SelectionBadge = () => {
  const selected = useEditor((s) => s.selectedUuid);
  return <span>{selected ?? "nothing selected"}</span>;
};

<CraftEditorProvider>
  <SelectionBadge />
</CraftEditorProvider>;
```

Actions keep their craft-core names — `selectNode`, `appendNodeTo`, `setNodes` and the rest — and can be replaced on the store, as in the Vue layer. `useIndicator(selector)` does the same for the drop-indicator store.

## Props

**CraftNodeTree**

| Prop            | Type                                          | Purpose                                                                    |
| --------------- | --------------------------------------------- | -------------------------------------------------------------------------- |
| `nodes`         | `CraftNode[]`                                 | The page tree's root nodes. Required.                                      |
| `resolverMap`   | `CraftNodeResolverMap`                        | Names components; `component` holds the React component or an element tag. |
| `resolver`      | `CraftNodeResolver`                           | A prebuilt resolver; wins over `resolverMap`.                              |
| `nodeDataMap`   | `Record<string, CraftNodeDatasource \| null>` | Resolved datasources by node uuid.                                         |
| `eventsContext` | `Record<string, unknown>`                     | `dispatch` receives every declared node event.                             |
| `context`       | `CraftNodePropsContext`                       | Top-level context buckets for prop bindings.                               |
| `richText`      | `RichTextContext`                             | Site-wide rich text settings: language, colours, fonts.                    |
