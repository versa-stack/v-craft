import { bindableElement, bindableProps } from "@versa-stack/craft-core";
import { camelize, type FunctionalComponent, inject, ref, resolveDynamicComponent, unref } from "vue";
import type CraftNodeResolver from "./CraftNodeResolver";

/** The parts of a component definition that say which props it has. */
type Definition = {
  name?: string;
  props?: string[] | Record<string, unknown>;
  mixins?: Definition[];
  extends?: Definition;
  __asyncLoader?: () => Promise<unknown>;
  __asyncResolved?: Definition;
};

const loaded = ref(0);

const declaredNames = (component?: Definition): string[] => {
  if (!component) return [];
  const { props, mixins = [], extends: base } = component;
  const own = Array.isArray(props) ? props : Object.keys(props ?? {});
  return [...own.map(camelize), ...[...mixins, base].flatMap(declaredNames)];
};

/** `bindableProps` for what `target` is: an element name or a component. */
export const bindProps = (target: unknown, props: Record<string, unknown>) => {
  let component = typeof target === "string" ? undefined : (target as Definition | undefined);
  const lazy = component?.__asyncLoader && !component.__asyncResolved ? component.__asyncLoader : undefined;
  if (component?.__asyncLoader) component = component.__asyncResolved;
  const declared = new Set(declaredNames(component));
  const bound = bindableProps(
    props,
    (name) => declared.has(camelize(name)),
    typeof target === "string" ? target : "",
  );
  // A lazy component's props are unknown until it has loaded: render again then,
  // if something was left out that it may declare.
  if (lazy && Object.keys(bound).length < Object.keys(props).length) {
    void loaded.value;
    lazy().then(() => loaded.value++, () => {});
  }
  return bound;
};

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
 * `bindProps` for `<component :is>`, so only during render. A CraftCanvas hands
 * its attributes to what `componentName` names.
 */
export const bindNodeProps = (is: unknown, props: Record<string, unknown>) => {
  const name = (is as Definition | undefined)?.name;
  if (name === "CraftCanvas" && typeof props.componentName === "string") {
    const resolver = unref(inject<CraftNodeResolver | null>("resolver", null));
    const target = resolver?.resolve(props.componentName)?.component ?? props.componentName;
    return { ...bindProps(target, props), componentName: props.componentName };
  }
  // The wrapper element is the site's choice, not the page's.
  if (name === "CraftRichTextViewer") {
    const { tag: _tag, ...rest } = props;
    return bindProps(is, rest);
  }
  return bindProps(is, props);
};
