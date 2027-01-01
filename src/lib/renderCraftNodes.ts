import { FormKitSchemaDefinition } from "@formkit/core";
import { Component, defineAsyncComponent, Fragment, h, VNode } from "vue";
import { CraftNode, CraftNodeDatasource, isVisible } from "./craftNode";
import type { CraftNodeEventsDispatch } from "../components/composable/useCraftNodeEvents";
import {
  bindableElement,
  buildCraftNodeTree,
  buildNodeEventHandlers,
  computeSlotChildren,
  createNodeBudget,
  storedName,
  type CraftNodeBudget,
} from "@versa-stack/craft-core";
import CraftNodeResolver, { CraftNodeResolverMap } from "./CraftNodeResolver";
import { bindProps } from "./bindProps";
import { NodeBoundary } from "../components/composable/useNodeBoundary";

export interface RenderOptions<
  T extends FormKitSchemaDefinition = FormKitSchemaDefinition,
> {
  resolverMap: CraftNodeResolverMap<T>;
  nodeDataMap?: Record<string, CraftNodeDatasource | null>;
  eventsContext?: Record<string, unknown>;
}

const lazy = new WeakMap<object, Component>();

/** A resolver entry may give a loader instead of the component; wrap each once. */
const lazyOrDirect = (component: Component | (() => Promise<Component>)): Component => {
  if (typeof component !== "function" || "setup" in component || "render" in component) return component as Component;
  if (!lazy.has(component)) lazy.set(component, defineAsyncComponent(component as () => Promise<Component>));
  return lazy.get(component)!;
};

/** `h` binds a listener only for an `on…` prop; another name would set an attribute. */
const isEventProp = (name: string): boolean => /^on[^a-z]/.test(name);

/** Whether `onClick` and the like names a DOM event or one of the entry's `events`. */
const isAllowedEvent = (prop: string, events: string[] | undefined): boolean => {
  const name = prop.slice(2);
  return [name.toLowerCase(), name.charAt(0).toLowerCase() + name.slice(1)].some((on) =>
    Object.hasOwn(
      buildNodeEventHandlers(
        { interactions: [{ on }] } as unknown as CraftNode,
        { dispatch: () => {} },
        {},
        { isBusy: () => false, setBusy: () => {} },
        events,
      ),
      on,
    ),
  );
};

function buildEventHandlers(
  node: CraftNode,
  eventsContext: Record<string, unknown>,
  events: string[] | undefined,
): Record<string, (...args: unknown[]) => void> {
  const dispatch = eventsContext.dispatch as CraftNodeEventsDispatch | undefined;
  if (!dispatch) return {};
  return Object.fromEntries(
    (node.interactions || [])
      .map((i) => i?.on)
      .filter((on): on is string => typeof on === "string" && isEventProp(on) && isAllowedEvent(on, events))
      .map((on) => [on, (...args: unknown[]) => dispatch(node, on, args, undefined, {})]),
  );
}

/** One child for each row, the row's values as its props. */
function computeDataChildren(
  node: CraftNode,
  data: CraftNodeDatasource,
  budget: CraftNodeBudget,
  slotName: string = "default",
): CraftNode[] {
  return computeSlotChildren(data, node.slots?.[slotName] || [], slotName, budget).map(
    ({ key, craftNode, dataItem }) => ({
      ...craftNode,
      uuid: key,
      props: { ...craftNode.props, ...dataItem },
    }),
  );
}

interface RenderPass {
  /** The nodes left for this render of the page. */
  budget: CraftNodeBudget;
  guard: (vnode: VNode) => VNode;
}

export function renderCraftNodeToVNode<
  T extends FormKitSchemaDefinition = FormKitSchemaDefinition,
>(
  node: CraftNode,
  resolver: CraftNodeResolver<T>,
  nodeDataMap?: Record<string, CraftNodeDatasource | null>,
  eventsContext?: Record<string, unknown>,
  pass: RenderPass = { budget: createNodeBudget(), guard: (vnode) => vnode },
  row = false,
): VNode | null {
  if (!isVisible(node) || (!row && !pass.budget.take())) {
    return null;
  }

  const resolved = resolver.resolveNode(node);
  const componentName = resolved?.componentName || storedName(node.componentName);
  const component = resolved?.component
    ? lazyOrDirect(resolved.component)
    : bindableElement(componentName);

  const props = bindProps(component ?? "", node.props || {}, resolved);

  const eventHandlers = eventsContext
    ? buildEventHandlers(node, eventsContext, resolved?.events)
    : {};

  const nodeData = nodeDataMap?.[node.uuid];
  let children: VNode[] | undefined;

  if (nodeData?.type) {
    const dataChildren = computeDataChildren(
      node,
      nodeData,
      pass.budget,
      nodeData.slotName || "default",
    );
    children = dataChildren
      .map((child) =>
        renderCraftNodeToVNode(
          child,
          resolver,
          nodeDataMap,
          eventsContext,
          pass,
          true,
        ),
      )
      .filter((v): v is VNode => v !== null);
  } else if (node.slots) {
    children = Object.values(node.slots)
      .flat()
      .map((child) =>
        renderCraftNodeToVNode(
          child,
          resolver,
          nodeDataMap,
          eventsContext,
          pass,
        ),
      )
      .filter((v): v is VNode => v !== null);
  }

  // A refused element name leaves only the children.
  if (!component) return h(Fragment, { key: node.uuid }, children ?? []);

  const vnode = h(component, { key: node.uuid, ...props, ...eventHandlers }, children);
  // Only a component can fail on its own; an element needs no boundary.
  return typeof component === "string" ? vnode : pass.guard(vnode);
}

export function renderCraftNodesToVNodes<
  T extends FormKitSchemaDefinition = FormKitSchemaDefinition,
>(nodes: CraftNode[], options: RenderOptions<T>): VNode[] {
  const resolver = new CraftNodeResolver(options.resolverMap);
  const pass: RenderPass = {
    budget: createNodeBudget(),
    guard: (vnode) => h(NodeBoundary, { key: vnode.key ?? undefined }, { default: () => vnode }),
  };
  return nodes
    .filter((node) => node && typeof node === "object")
    .map((node) => buildCraftNodeTree(node))
    .map((node) =>
      renderCraftNodeToVNode(
        node,
        resolver,
        options.nodeDataMap,
        options.eventsContext,
        pass,
      ),
    )
    .filter((v): v is VNode => v !== null);
}
