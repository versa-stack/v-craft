# Getting Started with v-craft

This guide will walk you through the absolute basics of v-craft, step by step. Even if you've never used a page builder before, you'll be creating pages in no time.

## What is v-craft?

v-craft is a Vue.js 3 library that lets you build drag-and-drop page editors. Think of it like LEGO blocks for web pages - you have different components (nodes) that you can drag, drop, and configure to build complete web pages without writing code.

## Installation (Super Simple)

### Step 1: Install the package

Open your terminal and run:

```bash
npm install @versa-stack/v-craft
```

### Step 2: Import what you need

In your Vue app, import the components, the editor store and the default resolvers:

```javascript
import { 
  CraftEditor, 
  CraftCanvas,
  useEditor,
  defaultResolvers
} from '@versa-stack/v-craft'
```

### Step 3: Set up your first editor

Create a file called `MyPageEditor.vue`:

```vue
<template>
  <div>
    <h1>My First Page Editor</h1>
    <CraftEditor :config="editorConfig">
      <CraftCanvas component-name="div" />
    </CraftEditor>
  </div>
</template>

<script setup>
import {
  CraftEditor,
  CraftCanvas,
  useEditor,
  defaultResolvers
} from '@versa-stack/v-craft'

const editor = useEditor()
editor.enable()

const editorConfig = {
  resolverMap: defaultResolvers,
  blueprintsLibrary: {
    groups: [
      {
        label: "Basic Components",
        blueprints: {
          text: {
            label: "Text Node",
            componentName: "CraftComponentSimpleText",
            props: {
              content: "Hello World!",
              componentName: "p"
            }
          }
        }
      }
    ]
  }
}
</script>
```

Three things make this work:

- `useEditor()` + `editor.enable()` turn on the editor's drag and drop.
- `<CraftCanvas component-name="div" />` inside `CraftEditor` creates the root canvas node components drop onto.
- `resolverMap` tells the editor which component each stored `componentName` means; `defaultResolvers` covers the components v-craft ships. A blueprint with `componentName: "CraftComponentSimpleText"` works out of the box because that component is in `defaultResolvers`.

That's it! You now have a working page editor: drag "Text Node" from the blueprints panel onto the canvas.

## Your First Component

Let's create a simple component you can drag and drop:

### Step 1: Create the component

Create `MyButton.vue`:

```vue
<template>
  <button :style="{ backgroundColor: color, padding: '10px 20px' }">
    {{ text }}
  </button>
</template>

<script setup>
const props = defineProps({
  text: {
    type: String,
    default: 'Click me!'
  },
  color: {
    type: String,
    default: '#007bff'
  }
})
</script>
```

### Step 2: Register it in your blueprints

Give the resolver your component and add it to your editor config:

```vue
<script setup>
import {
  CraftEditor,
  CraftCanvas,
  useEditor,
  defaultResolvers
} from '@versa-stack/v-craft'
import MyButton from './MyButton.vue'

const editor = useEditor()
editor.enable()

const editorConfig = {
  resolverMap: {
    ...defaultResolvers,
    MyButton: {
      componentName: 'MyButton',
      component: MyButton
    }
  },
  blueprintsLibrary: {
    groups: [
      {
        label: "My Components",
        blueprints: {
          myButton: {
            label: "My Button",
            componentName: "MyButton",
            props: {
              text: "Click me!",
              color: "#007bff"
            }
          }
        }
      }
    ]
  }
}
</script>
```

A `component` on the resolver entry means "this name is this component". A component without one does not render: names registered with `app.component` are not used.

## Next Steps

Now that you have the basics:
1. Learn about [Components](./components)
2. Understand [Blueprints](./blueprints)
3. Learn about [Resolvers](./resolvers)
4. Build [Data Wrappers](./data-wrappers)
