# craft-core

## What am I looking at

The framework-neutral core of the craft page editors: the page tree, the editor
stores and the logic around them. It contains no UI components. A renderer for a
UI framework, such as [v-craft](https://github.com/versa-stack/v-craft) for Vue,
builds on it.

The package is not published to npm yet.

## Where is the entry point

- File: [`src/index.ts`](src/index.ts), which lists everything the package exports.
- Functions: `createEditorStore` in [`src/store/editor.ts`](src/store/editor.ts)
  holds a page being edited.
- Run command: `npm run check`. This is a library, so there is no server to start.

## How it works

1. A page is a tree of `CraftNode` objects with named slots (`src/craftNode.ts`).
   `buildCraftNodeTree` fills in missing ids and parent links.
2. `CraftNodeResolver` (`src/CraftNodeResolver.ts`) maps a node's
   `componentName` to your component, default props and drag rules.
3. `createEditorStore` keeps the nodes and the selection. `subscribe` reports
   each change, so any framework can make it reactive.
4. `handleDragOver` and `handleDrop` (`src/dragCraftNode/`) move nodes, and
   `createIndicatorStore` (`src/store/indicator.ts`) positions the drop marker.
5. A renderer uses `resolveNodeContextProps`, `computeSlotChildren` and
   `buildNodeEventHandlers` (`src/renderTree.ts`) to bind data and events.
6. Rich text is a JSON document. `renderRichTextChildren`
   (`src/richTextRender.ts`) turns it into your framework's elements.

## Folder map

| Folder | Holds |
|---|---|
| `src/` | The library source |
| `src/store/` | Editor and drop indicator stores |
| `src/dragCraftNode/` | Drag and drop handling |
| `tests/` | Unit and packaging tests |
| `fixtures/` | Page trees and expected HTML shared with the renderers ([how to use](fixtures/README.md)) |
| `scripts/` | Regenerates the fixtures |

## Getting started

You need git and Node.js 22 (see `.nvmrc`), or
[devbox](https://www.jetify.com/devbox) followed by `devbox shell`.

```sh
git clone https://github.com/versa-stack/craft-core.git
cd craft-core
npm ci
npm run check
```

`check` runs `build`, `typecheck`, `lint` and `test`. Each also runs on its own
with `npm run <name>`.

## Stored paths

`readPath`, `readFirst` and `readMatches` read every stored path. They run no script.
The syntax is a subset of RFC 9535:

- names (`$.a.b`, `$['a.b']`), indexes (`[0]`, `[-1]`) and `[*]`;
- filters: `[?(@.a)]` (true-like), `[?(@.a==true)]`, `[?(@.a=='x' || @.a=='y')]`.

A compared text with round brackets or `||` in it gives no match, such as
`[?(@.name=='Shop (EU)')]`.

Anything else gives no match, including `..`, `&&`, other comparisons, slices and `[(...)]`.

Limits: 300 characters and 32 segments per path. Without `..`, the work grows with the
values the path visits: 100,000 values with 28 filter terms take about 65 ms on a
desktop machine (the test allows 2 s).

## Terms

- **Node:** one element of a page, with a component name, props and slots.
- **Slot:** a named list of child nodes.
- **Canvas:** a node named `CraftCanvas` that accepts dropped children.
- **Resolver:** the lookup from a component name to your component and its rules.
- **Blueprint:** a node template without ids, used to add new content.
- **Linked node:** a node that shows a subtree of another page, read-only.

## Licence

[MIT](LICENSE)
