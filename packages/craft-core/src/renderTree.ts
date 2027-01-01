import {
  CraftNode,
  CraftNodeBudget,
  CraftNodeDatasource,
  craftNodeIsCanvas,
  itemsDatasource,
} from "./craftNode";
import CraftNodeResolver, { CraftNodeComponentMap } from "./CraftNodeResolver";
import { formValues } from "./formValues";
import { isUnsafePath, setValueByPath } from "./setValueByPath";
import { readFirst } from "./readPath";

/**
 * A bag of named context buckets available to a node, e.g. the scoped slot
 * props exposed by an ancestor's slot, keyed by that slot's name.
 */
export type CraftNodePropsContext = Record<string, Record<string, unknown>>;

/** Default, resolver-less behavior: bare path lookup, no formatting. */
const defaultResolvePath = (mapping: unknown, contextData: unknown): unknown =>
  typeof mapping === "string" ? readFirst(mapping, contextData) : undefined;

/** Resolves a node's `slotsPropsPropsMap` bindings against the render context. */
export const resolveContextProps = <T = unknown, C = unknown>(
  slotsPropsPropsMap: CraftNode["slotsPropsPropsMap"],
  context: CraftNodePropsContext,
  resolver?: CraftNodeResolver<T, C>,
) => {
  const props: Record<string, unknown> = {};
  if (!slotsPropsPropsMap) return props;

  Object.entries(slotsPropsPropsMap).forEach(([contextKey, fieldMap]) => {
    const contextData = Object.prototype.hasOwnProperty.call(context, contextKey) ? context[contextKey] : undefined;
    if (contextData === undefined) return;

    Object.entries(fieldMap || {}).forEach(([toPath, mapping]) => {
      // A wrong path or mapping costs its own prop only.
      try {
        const value = resolver
          ? resolver.resolvePropertyValue(mapping, contextData)
          : defaultResolvePath(mapping, contextData);
        if (value === undefined || isUnsafePath(toPath)) return;
        setValueByPath(props, toPath, value);
      } catch (e) {
        console.error(`Mapping to "${toPath}" failed:`, e);
      }
    });
  });

  return props;
};

const VALUE_PROPS = ["modelValue", "defaultValue", "value"];

/** A field with a `name` defaults to the bound record (`context.data`) at that path. */
export const namedFieldPrefill = (
  node: CraftNode | undefined,
  context: CraftNodePropsContext,
  resolved: Record<string, unknown>,
) => {
  const name = node?.props?.name;
  const data = context.data;
  if (typeof name !== "string" || !name || !data || typeof data !== "object")
    return;
  if (
    VALUE_PROPS.some(
      (k) => node!.props[k] !== undefined || resolved[k] !== undefined,
    )
  )
    return;
  const value = name
    .split(".")
    .reduce<unknown>(
      (v, k) =>
        v != null && Object.prototype.hasOwnProperty.call(v, k) ? (v as Record<string, unknown>)[k] : undefined,
      data,
    );
  if (value !== undefined) resolved.defaultValue = value;
};

/** The props a rendered node gains from the render context (`slotsPropsPropsMap` plus named-field prefill). */
export const resolveNodeContextProps = <T = unknown, C = unknown>(
  node: CraftNode | undefined,
  context: CraftNodePropsContext,
  resolver?: CraftNodeResolver<T, C>,
): Record<string, unknown> => {
  const resolved = resolveContextProps(
    node?.slotsPropsPropsMap,
    context,
    resolver,
  );
  namedFieldPrefill(node, context, resolved);
  return resolved;
};

/** The datasource a rendered node expands with: the resolved map first, then a `dataItems` path into `contextData`. */
export const resolveNodeDatasource = (
  node: CraftNode,
  nodeDataMap?: Record<string, CraftNodeDatasource | null>,
  contextData?: unknown,
  fallbackNodeDataMap?: Record<string, CraftNodeDatasource | null>,
): CraftNodeDatasource | null => {
  return (
    nodeDataMap?.[node.uuid] ||
    fallbackNodeDataMap?.[node.uuid] ||
    itemsDatasource(node, contextData) ||
    null
  );
};

export type ComputedDataNode = {
  key: string;
  craftNode: CraftNode;
  dataItem: Record<string, unknown>;
};

/** Replicates a slot's children once per datasource entry; each replica carries its row as `dataItem`. */
export const computeDataNodes = (
  data: CraftNodeDatasource,
  children: CraftNode[],
  budget: CraftNodeBudget,
): ComputedDataNode[] => {
  const { take } = budget;
  if (data.type === "single") {
    return children.slice(0, take(children.length)).map((childNode) => ({
      key: `${childNode.uuid}-single`,
      craftNode: {
        ...childNode,
        props: {
          ...childNode.props,
        },
      },
      dataItem: data.item || {},
    }));
  }

  if (data.type === "list") {
    if (!Array.isArray(data.list)) return [];

    const list = data.list;
    return children.flatMap((childNode) =>
      // Only the granted rows are built.
      list.slice(0, take(list.length)).map((item, index) => ({
        key: `${childNode.uuid}-data-${index}`,
        craftNode: {
          ...childNode,
          props: {
            ...childNode.props,
          },
        },
        dataItem: item || {},
      })),
    );
  }

  return [];
};

/** The children a slot renders under a datasource — empty when the source targets another slot. */
export const computeSlotChildren = (
  data: CraftNodeDatasource | null | undefined,
  children: CraftNode[],
  slotName: string,
  budget: CraftNodeBudget,
): ComputedDataNode[] => {
  if (!data) return [];
  if (data.slotName && data.slotName !== slotName) return [];
  return computeDataNodes(data, children, budget);
};

/** The slot names a rendered node receives: resolver-declared non-empty slots, else `default` when anything is slotted. */
export const renderableSlots = <T = unknown, C = unknown>(
  node: CraftNode,
  resolved?: CraftNodeComponentMap<T, C>,
): string[] => {
  const slotNodes = node.slots || {};
  if (
    !craftNodeIsCanvas(node) &&
    !Object.values(slotNodes).some((c) => c.length > 0)
  ) {
    return [];
  }
  const resolverSlots = resolved?.slots;
  if (resolverSlots && resolverSlots.length > 0) {
    // An empty named slot is not passed: a layout that sizes itself by the
    // slots it gets would reserve room for nothing.
    return resolverSlots.filter(
      (s) => s === "default" || (slotNodes[s]?.length ?? 0) > 0,
    );
  }
  return ["default"];
};

/**
 * The context a slot's children resolve against: the parent's context plus
 * this slot's scoped-props bucket (filtered to the keys the resolver allows)
 * and the datasource row as `data`.
 */
export const buildChildContext = <T = unknown, C = unknown>(
  node: CraftNode,
  resolver: CraftNodeResolver<T, C> | undefined,
  context: CraftNodePropsContext,
  slotName: string,
  slotProps: Record<string, unknown> = {},
  dataItem?: Record<string, unknown>,
): CraftNodePropsContext => {
  const allowedKeys = resolver?.getSlotsProps?.(node)?.[slotName];
  const bucket = allowedKeys
    ? Object.fromEntries(
        allowedKeys
          .filter((key) => key in slotProps)
          .map((key) => [key, slotProps[key]]),
      )
    : slotProps;

  const childContext: CraftNodePropsContext = {
    ...(context || {}),
    [slotName]: bucket,
  };

  if (dataItem !== undefined) {
    childContext.data = dataItem;
  }

  return childContext;
};

/** Helpers the host's dispatch can use to act on the rendered page. */
export interface CraftNodeEventsRuntime {
  getNodes?: () => Record<string, CraftNode> | null;
  getNode?: (uuid: string) => CraftNode | null;
  /** Live runtime values captured from value-bearing nodes (e.g. what a user typed), keyed by uuid. */
  nodeValues?: Record<string, Record<string, unknown>>;
  /** Patch another node's rendered props at runtime, by uuid. */
  setNodeProps?: (uuid: string, patch: Record<string, unknown>) => void;
  /** Patch this rendered instance's own props, e.g. on one of many list items. */
  setSelfProps?: (patch: Record<string, unknown>) => void;
  /** Page-scoped bag shared across dispatches. */
  state?: Record<string, unknown>;
  /** The data item this node was rendered with by a bound ancestor. */
  getData?: () => unknown;
  /** Named field values inside the node `scopeUuid`, prefill included. */
  formValues?: (scopeUuid: string) => Record<string, unknown>;
}

/**
 * Host handler for a node event, provided as `eventsContext.dispatch`.
 * Return a Promise to mark the node busy: while pending the node carries
 * `aria-busy="true"` and repeat fires of any of its events are ignored.
 */
export type CraftNodeEventsDispatch = (
  node: CraftNode,
  eventName: string,
  args: unknown[],
  data: unknown,
  runtime: CraftNodeEventsRuntime,
) => unknown;

/** Framework hook for the busy flag a dispatch promise sets; each renderer wires it to its own reactivity. */
export type CraftNodeEventBusyness = {
  isBusy: () => boolean;
  setBusy: (busy: boolean) => void;
};

const DOM_EVENTS = new Set(
  (
    "click dblclick contextmenu mousedown mouseup mouseenter mouseleave mouseover mouseout mousemove " +
    "pointerdown pointerup pointerenter pointerleave pointermove pointercancel touchstart touchend touchmove " +
    "touchcancel keydown keyup keypress focus blur focusin focusout input change submit reset invalid select " +
    "scroll wheel drag dragstart dragend dragenter dragleave dragover drop copy cut paste load error play " +
    "pause ended toggle animationend transitionend"
  ).split(" "),
);

/**
 * Builds the handlers a node's `interactions` declare: each fires the host's
 * `eventsContext.dispatch` with the node, the event name, the call arguments,
 * the bound data item and the runtime helpers. A promise result suppresses
 * repeat fires until it settles. A handler is built for a DOM event, or for a
 * name in `events` from the node's resolver entry.
 */
export const buildNodeEventHandlers = (
  craftNode: CraftNode,
  ctx: Record<string, unknown>,
  runtime: CraftNodeEventsRuntime,
  busy: CraftNodeEventBusyness,
  events: string[] = [],
): Record<string, (...args: unknown[]) => void> => {
  const dispatch = ctx.dispatch as CraftNodeEventsDispatch | undefined;
  const names = new Set(
    (craftNode?.interactions || [])
      .map((i) => i?.on)
      // A renderer reads `vnode…` and `onVnode…` as its own lifecycle hooks.
      .filter(
        (on): on is string =>
          typeof on === "string" && (DOM_EVENTS.has(on) || events.includes(on)) && !/^(on-?)?vnode/i.test(on),
      ),
  );
  if (!dispatch || !names.size) return {};

  const rt: CraftNodeEventsRuntime = {
    formValues: (scopeUuid) =>
      formValues(runtime.getNodes?.(), runtime.nodeValues, scopeUuid),
    ...runtime,
  };

  const fire =
    (eventName: string) =>
    (...args: unknown[]) => {
      if (busy.isBusy()) return;
      let result: unknown;
      try {
        result = dispatch(craftNode, eventName, args, rt.getData?.(), rt);
      } catch (e) {
        console.error(`Event dispatch failed for "${eventName}":`, e);
        return;
      }
      if (result instanceof Promise) {
        busy.setBusy(true);
        result
          .catch((e) =>
            console.error(`Event dispatch failed for "${eventName}":`, e),
          )
          .finally(() => busy.setBusy(false));
      }
    };

  return Object.fromEntries([...names].map((n) => [n, fire(n)]));
};
