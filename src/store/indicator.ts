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

export type { IndicatorState } from "@versa-stack/craft-core";

export type IndicatorStoreType = ReturnType<typeof useIndicator>;

export const VCraftIndicatorStoreKey: InjectionKey<IndicatorStore> = Symbol(
  "v-craft-indicator-store",
);

const appStores = new WeakMap<App, IndicatorStore>();
let defaultStore: IndicatorStore | null = null;

const create = (): IndicatorStore =>
  reactive(createIndicatorStore()) as IndicatorStore;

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

  const resolvedApp = app ?? getCurrentInstance()?.appContext.app;
  if (resolvedApp) {
    let store = appStores.get(resolvedApp);
    if (!store) {
      store = create();
      appStores.set(resolvedApp, store);
    }
    return store;
  }

  if (!defaultStore) {
    defaultStore = create();
  }
  return defaultStore;
}
