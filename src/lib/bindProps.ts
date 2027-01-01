import { bindableElement, bindableProps, componentProps, type ComponentPropRules } from "@versa-stack/craft-core";
import { type FunctionalComponent, resolveDynamicComponent } from "vue";

/** What a resolver entry says about the props of its component. */
export type NodeEntry = ComponentPropRules & { component?: unknown; defaultProps?: Record<string, unknown> };

/** Vue reads no object key of a prop as more than data. */
export const TEXT_KEYS: string[] = [];

/** A browser throws on these `value`s, which would stop the page. */
const withoutRefusedValue = (element: string, bound: Record<string, unknown>) => {
  const name = element.toLowerCase();
  const refused =
    (name === "input" && String(bound.type).toLowerCase() === "file") ||
    ((name === "meter" || name === "progress") && !Number.isFinite(Number(bound.value)));
  if (refused) delete bound.value;
  return bound;
};

/**
 * The stored and data-mapped props for `target`, an element name or a component
 * with its resolver entry. The host's `defaultProps` are merged after the rule.
 */
export const bindProps = (
  target: unknown,
  props: Record<string, unknown>,
  entry?: NodeEntry,
): Record<string, unknown> => ({
  ...entry?.defaultProps,
  ...(typeof target === "string"
    ? withoutRefusedValue(target, bindableProps(props, target, TEXT_KEYS))
    : componentProps(props, entry, TEXT_KEYS)),
});

/** Stands in for a refused element: its children only. */
const ChildrenOnly: FunctionalComponent = (_, { slots }) => Object.values(slots).map((slot) => slot?.({}));
ChildrenOnly.inheritAttrs = false;

/** A string is an element name only: one that Vue would take for a registered component gives null. */
const elementName = (name: string): string | null =>
  typeof resolveDynamicComponent(name) === "string" ? bindableElement(name) : null;

/**
 * What `<component :is>` may create for `is`: a component as it is, a string
 * only as an element with an allowed name. Only during render.
 */
export const renderable = (is: unknown) => {
  if (typeof is !== "string") return typeof is === "object" || typeof is === "function" ? (is ?? ChildrenOnly) : ChildrenOnly;
  return elementName(is) ?? ChildrenOnly;
};

/**
 * `bindProps` for `<component :is>`. A CraftCanvas hands its attributes to what
 * `componentName` names; `entry` is the entry of that name.
 */
export const bindNodeProps = (is: unknown, props: Record<string, unknown>, entry?: NodeEntry) => {
  const { componentName, ...rest } = props;
  if ((is as { name?: string } | undefined)?.name === "CraftCanvas" && typeof componentName === "string") {
    return { ...bindProps(entry?.component ?? componentName, rest, entry), componentName };
  }
  return bindProps(is, props, entry);
};
