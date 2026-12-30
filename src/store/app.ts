import { inject, type App, type InjectionKey } from "vue";

const VCraftAppKey: InjectionKey<App> = Symbol("v-craft-app");
const registeredApps = new WeakSet<App>();

/**
 * Provides the app under a key so code inside `app.runWithContext` — a
 * router guard or plugin, where there is an injection context but no
 * component instance — finds it again.
 */
export const registerApp = (app: App): void => {
  if (!registeredApps.has(app)) {
    registeredApps.add(app);
    app.provide(VCraftAppKey, app);
  }
};

/** The app behind the current injection context, or null. */
export const injectedApp = (): App | null => inject(VCraftAppKey, null);
