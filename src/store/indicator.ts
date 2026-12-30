import {
  App,
  getCurrentInstance,
  hasInjectionContext,
  inject,
  reactive,
  type InjectionKey,
} from "vue";
import {
  createIndicatorStore,
  type IndicatorStore,
} from "@versa-stack/craft-core";
import { injectedApp, registerApp } from "./app";

export type { IndicatorState } from "@versa-stack/craft-core";

export type IndicatorStoreType = ReturnType<typeof useIndicator>;

export const VCraftIndicatorStoreKey: InjectionKey<IndicatorStore> = Symbol(
  "v-craft-indicator-store",
);

const appStores = new WeakMap<App, IndicatorStore>();
let defaultStore: IndicatorStore | null = null;

/**
 * A fresh indicator store — provide it under {@link VCraftIndicatorStoreKey}
 * to give a subtree its own drop-indicator state.
 */
export const createVCraftIndicatorStore = (): IndicatorStore => {
  const store = reactive(createIndicatorStore()) as IndicatorStore;
  // A destructured action would write the raw store, invisible to Vue; bound
  // to the proxy its writes stay reactive and reach replaced actions.
  for (const key of Object.keys(store) as (keyof IndicatorStore)[]) {
    const value = store[key];
    if (typeof value === "function") {
      (store as Record<string, unknown>)[key] = value.bind(store);
    }
  }
  return store;
};

/**
 * The drop-indicator store as a reactive object: injected when a tree
 * provides `VCraftIndicatorStoreKey`, otherwise scoped to the Vue app.
 * Outside any app one default instance serves every call.
 */
export function useIndicator(app?: App): IndicatorStore {
  if (hasInjectionContext()) {
    const provided = inject(VCraftIndicatorStoreKey, null);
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
      store = createVCraftIndicatorStore();
      appStores.set(resolvedApp, store);
    }
    return store;
  }

  if (!defaultStore) {
    defaultStore = createVCraftIndicatorStore();
  }
  return defaultStore;
}
