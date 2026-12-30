import { FormKitSchemaDefinition } from "@formkit/core";
import {
  App,
  Component,
  getCurrentInstance,
  hasInjectionContext,
  inject,
  reactive,
  type InjectionKey,
} from "vue";
import {
  createEditorStore,
  type CraftNode,
  type EditorStore,
} from "@versa-stack/craft-core";
import {
  convertRichTextNodeToSimpleText,
  convertSimpleTextNodeToRichText,
} from "../lib/richText";
import { injectedApp, registerApp } from "./app";

export type { EditorState } from "@versa-stack/craft-core";

type VCraftEditorStore = EditorStore<FormKitSchemaDefinition, Component> & {
  convertSimpleTextToRichText(nodeUuid: string): CraftNode | null;
  undoRichTextConversion(nodeUuid: string): boolean;
  convertRichTextToSimpleText(nodeUuid: string): CraftNode | null;
  /** Nodes as stored before `convertSimpleTextToRichText`, by uuid, for `undoRichTextConversion`. */
  richTextConversionOriginals: Map<string, CraftNode>;
};

export type EditorStoreInstanceType = ReturnType<typeof useEditor>;

export const VCraftEditorStoreKey: InjectionKey<VCraftEditorStore> = Symbol(
  "v-craft-editor-store",
);

const appStores = new WeakMap<App, VCraftEditorStore>();
let defaultStore: VCraftEditorStore | null = null;

/**
 * A fresh editor store — provide it under {@link VCraftEditorStoreKey} to give
 * a subtree its own editor state, e.g. two editors on one page.
 */
export const createVCraftEditorStore = (): VCraftEditorStore => {
  const store = reactive(
    Object.assign(createEditorStore<FormKitSchemaDefinition, Component>(), {
      richTextConversionOriginals: new Map<string, CraftNode>(),
      convertSimpleTextToRichText(
        this: VCraftEditorStore,
        nodeUuid: string,
      ): CraftNode | null {
        const node = this.nodeMap.get(nodeUuid);
        if (!node || node.link || node.componentName !== "CraftComponentSimpleText") {
          return null;
        }

        this.richTextConversionOriginals.set(
          nodeUuid,
          JSON.parse(JSON.stringify(node)) as CraftNode,
        );
        const converted = convertSimpleTextNodeToRichText(node);
        this.replaceNode(nodeUuid, converted);
        return converted;
      },
      undoRichTextConversion(
        this: VCraftEditorStore,
        nodeUuid: string,
      ): boolean {
        const original = this.richTextConversionOriginals.get(nodeUuid);
        const node = this.nodeMap.get(nodeUuid);
        if (
          !original ||
          !node ||
          node.componentName !== "CraftComponentRichText"
        ) {
          return false;
        }
        this.replaceNode(nodeUuid, original);
        this.richTextConversionOriginals.delete(nodeUuid);
        return true;
      },
      convertRichTextToSimpleText(
        this: VCraftEditorStore,
        nodeUuid: string,
      ): CraftNode | null {
        const node = this.nodeMap.get(nodeUuid);
        if (!node || node.link || node.componentName !== "CraftComponentRichText") {
          return null;
        }

        const converted = convertRichTextNodeToSimpleText(node);
        this.replaceNode(nodeUuid, converted);
        this.richTextConversionOriginals.delete(nodeUuid);
        return converted;
      },
    }),
  ) as VCraftEditorStore;
  // A destructured action would write the raw store, invisible to Vue; bound
  // to the proxy its writes stay reactive and reach replaced actions.
  for (const key of Object.keys(store) as (keyof VCraftEditorStore)[]) {
    const value = store[key];
    if (typeof value === "function") {
      (store as Record<string, unknown>)[key] = value.bind(store);
    }
  }
  return store;
};

/**
 * The editor store as a reactive object: same members as before, writable
 * state and replaceable actions. Injected when a tree provides
 * `VCraftEditorStoreKey`, otherwise scoped to the Vue app — two apps (or
 * server requests) never share an instance. Outside any app — tests and
 * plain scripts — one default instance serves every call.
 */
export function useEditor(app?: App): VCraftEditorStore {
  if (hasInjectionContext()) {
    const provided = inject(VCraftEditorStoreKey, null);
    if (provided) {
      return provided;
    }
  }

  const resolvedApp =
    app ??
    getCurrentInstance()?.appContext.app ??
    (hasInjectionContext() ? (injectedApp() ?? undefined) : undefined);
  if (resolvedApp) {
    registerApp(resolvedApp);
    let store = appStores.get(resolvedApp);
    if (!store) {
      store = createVCraftEditorStore();
      appStores.set(resolvedApp, store);
    }
    return store;
  }

  if (!defaultStore) {
    defaultStore = createVCraftEditorStore();
  }
  return defaultStore;
}
