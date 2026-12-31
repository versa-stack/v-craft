import type { Component } from "vue";

/**
 * Reads the `default` values declared in a resolved component's props options
 * so the inspector can prefill fields with the values the component would
 * actually render with. Functional components, async loaders and array-style
 * `props` declarations carry no defaults and contribute nothing.
 */
export const componentPropDefaults = (
  component: Component | undefined,
): Record<string, unknown> => {
  const propsOptions = (component as { props?: unknown } | undefined)?.props;
  if (
    !propsOptions ||
    typeof propsOptions !== "object" ||
    Array.isArray(propsOptions)
  ) {
    return {};
  }

  const defaults: Record<string, unknown> = {};
  Object.entries(
    propsOptions as Record<string, { default?: unknown }>,
  ).forEach(([name, option]) => {
    if (!option || typeof option !== "object" || !("default" in option)) return;
    const fallback = option.default;
    try {
      defaults[name] =
        typeof fallback === "function"
          ? (fallback as () => unknown)()
          : fallback;
    } catch {
      // Factories that need runtime props context contribute no default.
    }
  });
  return defaults;
};
