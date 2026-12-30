import { bindableElement, bindableProps } from "@versa-stack/craft-core";
import { camelize, ref, resolveDynamicComponent } from "vue";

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
  if (component?.__asyncLoader) {
    // Its props are unknown until it has loaded; read `loaded` to render again.
    if (!component.__asyncResolved) {
      void loaded.value;
      component.__asyncLoader().then(() => loaded.value++, () => {});
    }
    component = component.__asyncResolved;
  }
  const declared = new Set(declaredNames(component));
  return bindableProps(
    props,
    (name) => declared.has(camelize(name)),
    typeof target === "string" ? target : "",
  );
};

/**
 * `bindProps` for `<component :is>`, so only during render. A CraftCanvas hands
 * its attributes to what `componentName` names.
 */
export const bindNodeProps = (is: unknown, props: Record<string, unknown>) => {
  let target = typeof is === "string" ? resolveDynamicComponent(is) : is;
  if ((target as Definition | undefined)?.name === "CraftCanvas" && typeof props.componentName === "string") {
    target = resolveDynamicComponent(props.componentName);
    return { ...bindProps(target, props), componentName: props.componentName };
  }
  return bindProps(target, props);
};

export { bindableElement };
