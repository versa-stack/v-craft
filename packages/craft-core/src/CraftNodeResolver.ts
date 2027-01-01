import { readFirst } from "./readPath";
import { type ComponentPropRules, storedName } from "./bindableProps";
import { CraftNode, craftNodeIsCanvas, CraftNodeRules } from "./craftNode";

export type CraftNodeComponentMap<T = unknown, C = unknown> = {
  componentName: string;
  label?: string;
  component?: C | (() => Promise<C>);
  propsSchema?: T;
  eventsSchema?: T;
  defaultProps?: Record<string, unknown>;
  rules?: CraftNodeRules;
  slots?: string[];
  slotsProps?: Record<string, string[]>;
  /** Events of the component, besides DOM events, that a page may handle. */
  events?: string[];
} & ComponentPropRules;

export type CraftNodeResolverMap<
  T = unknown,
  C = unknown,
> = Record<string, CraftNodeComponentMap<T, C>>;

export type ResolveComponentHook<C = unknown> = (
  craftNode: CraftNode,
  defaultResolver: (name: string) => C | (() => Promise<C>) | undefined,
) => C | (() => Promise<C>) | undefined;

/**
 * Lets a consuming app interpret a `slotsPropsPropsMap` mapping value however
 * it likes (e.g. a formatter/transform pipeline) instead of the plain
 * path default. `defaultResolve` reads a path from `contextData` —
 * call it directly for the bare-string case, or as a source-value primitive
 * within a richer mapping shape.
 */
export type ResolvePropertyValueHook = (
  mapping: unknown,
  contextData: any,
  defaultResolve: (path: string) => unknown,
) => unknown;

export class CraftNodeResolver<T = unknown, C = unknown> {
  resolverMap: CraftNodeResolverMap<T, C> = Object.create(null);
  private resolveComponentHook?: ResolveComponentHook<C>;
  private resolvePropertyValueHook?: ResolvePropertyValueHook;

  constructor(resolverMap: Record<string, CraftNodeComponentMap<T, C>> = {}) {
    this.setResolverMap(resolverMap);
  }

  setResolverMap(resolverMap: Record<string, CraftNodeComponentMap<T, C>>) {
    // No prototype: only the names given here are components.
    this.resolverMap = Object.create(null);
    Object.entries(resolverMap).forEach(([_, value]) => {
      this.resolverMap[value.componentName] = value;
    });
  }

  onResolveComponent(hook: ResolveComponentHook<C>): void {
    this.resolveComponentHook = hook;
  }

  onResolvePropertyValue(hook: ResolvePropertyValueHook): void {
    this.resolvePropertyValueHook = hook;
  }

  resolvePropertyValue(mapping: unknown, contextData: any): unknown {
    const defaultResolve = (path: string): unknown => readFirst(path, contextData);

    if (this.resolvePropertyValueHook) {
      return this.resolvePropertyValueHook(mapping, contextData, defaultResolve);
    }

    return typeof mapping === "string" ? defaultResolve(mapping) : undefined;
  }

  resolve(name: string): CraftNodeComponentMap<T, C> {
    // A list or an object would match an entry as its text.
    return this.resolverMap[storedName(name) || ""];
  }

  resolveComponent(craftNode: CraftNode): C | (() => Promise<C>) | undefined {
    const componentName = craftNodeIsCanvas(craftNode)
      ? craftNode.props.componentName
      : craftNode.componentName;

    const defaultResolver = (name: string): C | (() => Promise<C>) | undefined => {
      const resolved = this.resolve(name);
      if (!resolved?.component) {
        return undefined;
      }
      if (
        typeof resolved.component === "function" &&
        !("setup" in resolved.component) &&
        !("render" in resolved.component)
      ) {
        return resolved.component as () => Promise<C>;
      }
      return resolved.component;
    };

    if (this.resolveComponentHook) {
      const result = this.resolveComponentHook(craftNode, defaultResolver);
      if (result) {
        return result;
      }
    }

    return defaultResolver(componentName);
  }

  getDefaultProps(craftNode: CraftNode): Record<string, unknown> {
    return this.resolveNode(craftNode)?.defaultProps || {};
  }

  resolveNode(craftNode: CraftNode): CraftNodeComponentMap<T, C> {
    const result = craftNodeIsCanvas(craftNode)
      ? this.resolve(craftNode.props.componentName)
      : this.resolve(craftNode.componentName);
    return result;
  }

  getSchema(craftNode: CraftNode): T {
    return (this.resolveNode(craftNode)?.propsSchema || {}) as T;
  }

  getEventsSchema(craftNode: CraftNode): T {
    return (this.resolveNode(craftNode)?.eventsSchema || {}) as T;
  }

  getRules(craftNode: CraftNode): CraftNodeRules {
    return this.resolveNode(craftNode)?.rules || {};
  }

  getSlotsProps(craftNode: CraftNode): Record<string, string[]> {
    return this.resolveNode(craftNode)?.slotsProps || {};
  }
}

export default CraftNodeResolver;
