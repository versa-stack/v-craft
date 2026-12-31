<script lang="ts" setup>
import StaticRenderer from "./components/demo/editor-app/static-renderer.vue"
</script>

# Static Renderer (SSR Compatible)

The `CraftStaticRenderer` component and `renderCraftNodesToVNodes` function provide SSR-compatible rendering of CraftNode content without the editor store.

::: info Static Renderer Demo
Below you can see a working demo of the Static Renderer.<br/>
It renders CraftNode content without any editor state, making it suitable for SSR and static site generation.
:::

---

<DemoContainer>
  <StaticRenderer />
</DemoContainer>

::: details Show Code
<<< @/components/demo/editor-app/static-renderer.vue
:::

## When to Use

Use the static renderer when:

- Building static sites with Nuxt, Astro, or similar frameworks
- Server-side rendering page content
- Displaying view-only content without editor functionality
- Pre-rendering pages at build time

## CraftStaticRenderer Component

The simplest way to render CraftNode arrays in SSR environments.

### Basic Usage

```vue
<template>
  <CraftStaticRenderer
    :nodes="pageContent"
    :resolver-map="resolverMap"
  />
</template>

<script setup>
import { CraftStaticRenderer } from '@versa-stack/v-craft'

const resolverMap = {
  MyButton: {
    componentName: 'MyButton',
    defaultProps: { variant: 'primary' }
  },
  MyText: {
    componentName: 'MyText',
    defaultProps: {}
  }
}

const pageContent = [
  {
    uuid: '1',
    componentName: 'MyText',
    props: { content: 'Hello World' },
    slots: {}
  }
]
</script>
```

### Props

| Prop | Type | Required | Description |
|------|------|----------|-------------|
| `nodes` | `CraftNode[]` | Yes | Array of CraftNode objects to render |
| `resolverMap` | `CraftNodeResolverMap` | Yes | Component resolver configuration |
| `nodeDataMap` | `Record<string, CraftNodeDatasource>` | No | Data sources keyed by node UUID |
| `eventsContext` | `Record<string, any>` | No | Context object available to event handlers |
| `resolveLink` | `(link: { page: string; node: string }) => Promise<CraftNode \| null>` | No | Resolves a linked instance to its subtree; see [Linked Content](#linked-content) |

### Linked Content

A page saved by the editor can contain linked instances — nodes serialized as
`{ uuid, parentUuid, link: { page, node }, label }` with no slots of their own.
The static renderer shows their resolved subtree when you pass `resolveLink`,
renders a `Broken link` placeholder when the resolver returns `null` or rejects,
and renders nothing for the node without a resolver.

```vue
<CraftStaticRenderer
  :nodes="pageContent"
  :resolver-map="resolverMap"
  :resolve-link="(link) => fetchLinkedSubtree(link.page, link.node)"
/>
```

Linked content renders read-only: a circular link (a resolved subtree that
links back to an ancestor's target) stops at the placeholder instead of
nesting forever.

### Nuxt Example

```vue
<template>
  <div class="page-content">
    <CraftStaticRenderer
      v-if="content?.length"
      :nodes="content"
      :resolver-map="resolverMap"
    />
  </div>
</template>

<script setup>
import { CraftStaticRenderer } from '@versa-stack/v-craft'

const { $vcraftConfig } = useNuxtApp()
const resolverMap = $vcraftConfig?.resolverMap || {}

const { data: content } = await useFetch('/api/page-content')
</script>
```

## renderCraftNodesToVNodes Function

For programmatic rendering or custom render functions.

### Basic Usage

```ts
import { renderCraftNodesToVNodes } from '@versa-stack/v-craft'
import { h } from 'vue'

const vnodes = renderCraftNodesToVNodes(nodes, {
  resolverMap,
  componentRegistry: { MyButton, MyText }
})
```

### Options

```ts
interface RenderOptions<T> {
  resolverMap: CraftNodeResolverMap<T>
  componentRegistry?: Record<string, any>
}
```

| Option | Type | Required | Description |
|--------|------|----------|-------------|
| `resolverMap` | `CraftNodeResolverMap` | Yes | Component resolver configuration |
| `componentRegistry` | `Record<string, Component>` | No | Map of component names to actual components. If not provided, component names are used as-is (requires global registration) |

### Custom Render Function Example

```vue
<script setup>
import { renderCraftNodesToVNodes } from '@versa-stack/v-craft'
import { h, computed } from 'vue'
import MyButton from './MyButton.vue'
import MyText from './MyText.vue'

const props = defineProps<{
  nodes: CraftNode[]
}>()

const resolverMap = {
  MyButton: { componentName: 'MyButton' },
  MyText: { componentName: 'MyText' }
}

const renderedContent = computed(() => 
  renderCraftNodesToVNodes(props.nodes, {
    resolverMap,
    componentRegistry: { MyButton, MyText }
  })
)
</script>

<template>
  <component :is="() => renderedContent" />
</template>
```

## Comparison with CraftFrame

| Feature | CraftFrame | CraftStaticRenderer |
|---------|------------|---------------------|
| SSR Compatible | ❌ | ✅ |
| Shared editor state | ✅ | ❌ |
| Edit Mode | ✅ | ❌ |
| View-Only Mode | ✅ | ✅ |
| Drag & Drop | ✅ | ❌ |
| Event Handlers | ✅ | ✅ |
| Data Sources | ✅ | ✅ |
| Visibility Control | ✅ | ✅ |

## Migration from CraftFrame

If you're currently using `CraftFrame` with `viewOnly: true` and experiencing SSR issues:

### Before (SSR Error)

```vue
<template>
  <CraftFrame :view-only="true" :resolver-map="resolverMap" />
</template>

<script setup>
import { CraftFrame, useEditor } from '@versa-stack/v-craft'

const editor = useEditor()
editor.setNodes(content)
</script>
```

### After (SSR Compatible)

```vue
<template>
  <CraftStaticRenderer :nodes="content" :resolver-map="resolverMap" />
</template>

<script setup>
import { CraftStaticRenderer } from '@versa-stack/v-craft'
</script>
```

## Nested Content

The static renderer handles nested content automatically:

```ts
const nodes = [
  {
    uuid: '1',
    componentName: 'Container',
    props: { padding: '20px' },
    slots: {
      default: [
        {
          uuid: '2',
          componentName: 'MyText',
          props: { content: 'Nested content' },
          slots: {}
        }
      ]
    }
  }
]
```

Content is passed as default slot content to parent components.

## Event Handlers

Event handlers work the same as in `CraftFrame`. Define events on nodes and provide context:

```vue
<template>
  <CraftStaticRenderer
    :nodes="nodes"
    :resolver-map="resolverMap"
    :events-context="eventsContext"
  />
</template>

<script setup>
// v-craft never evaluates content. Each `interactions[].on` event is handed to
// `dispatch(node, eventName, args, data, runtime)`; return a Promise to mark the
// node `aria-busy` and ignore repeat fires until it settles.
const eventsContext = {
  dispatch: (node, eventName, args, data, runtime) => runInteractions(node, eventName, data, runtime),
}

const nodes = [
  {
    uuid: '1',
    componentName: 'MyButton',
    props: { label: 'Click me' },
    interactions: [{ on: 'click', steps: [{ action: 'showMessage', message: 'Button clicked!' }] }],
    slots: {}
  }
]
</script>
```

::: info Data Binding
For information about binding dynamic data to nodes using `nodeDataMap`, see the [Data Wrappers](./data-wrappers) documentation.
:::

## Limitations

The static renderer is designed for view-only SSR scenarios:

- **No editor state**: Cannot select, drag, or modify nodes
- **No node refs**: Does not register DOM element references

For editing capabilities, use `CraftFrame` on the client side.

## Which props reach an element

Every renderer binds only props an element may take, from stored content and from data alike:

- **Markup and text:** `innerHTML`, `outerHTML`, `textContent`, `innerText` and `srcdoc` are left out, and so is `text` on elements.
- **Handlers:** `on…` props are bound only when they are functions. Use `interactions` in stored content.
- **Vue prefixes:** names starting with `.` or `^` are left out.
- **URLs:** `href`, `src` and other URL attributes take `http`, `https`, `mailto`, `tel` and relative URLs.
- **Inline images:** `src` of `img` and `poster` of `video` also take `blob:` and `data:` images (PNG, JPEG, GIF, WebP, AVIF, SVG).

Element names from stored content become elements only if they are plain names (letters, digits and `-`, starting with a letter) other than `script`, `base`, `meta`, `link` and `style`. Another name creates no element; its children still render.

A component receives every prop it declares, unchanged. What it does with them is up to the component.
