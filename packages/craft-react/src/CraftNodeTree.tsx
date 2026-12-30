import {
  createElement,
  Fragment,
  useMemo,
  useRef,
  useState,
  type ComponentType,
  type ReactElement,
} from "react";
import {
  buildChildContext,
  buildNodeEventHandlers,
  capturedFor,
  computeSlotChildren,
  isVisible,
  renderableSlots,
  resolveNodeContextProps,
  resolveNodeDatasource,
  CraftNode,
  CraftNodeDatasource,
  CraftNodePropsContext,
  CraftNodeResolver,
  CraftNodeResolverMap,
  resolveNodeName,
} from "@versa-stack/craft-core";

/** A React component, or the name of an intrinsic element such as `"section"`. */
export type CraftReactComponent =
  ComponentType<Record<string, unknown>> | string;

export type CraftNodeResolverMapReact = CraftNodeResolverMap<
  unknown,
  CraftReactComponent
>;

export type CraftNodeTreeProps = {
  /** The page tree's root nodes, usually a canvas' children. */
  nodes: CraftNode[];
  /** The component lookup of craft-core, holding React components. */
  resolverMap?: CraftNodeResolverMapReact;
  /** A prebuilt resolver; wins over `resolverMap`. */
  resolver?: CraftNodeResolver<unknown, CraftReactComponent>;
  /** Resolved datasources by node uuid — build them with craft-core's `mapData`. */
  nodeDataMap?: Record<string, CraftNodeDatasource | null>;
  /** Event context; `dispatch` receives every declared node interaction. */
  eventsContext?: Record<string, unknown>;
  /** Top-level context buckets for `slotsPropsPropsMap` bindings. */
  context?: CraftNodePropsContext;
};

type TreeRuntime = {
  /** Runtime prop patches by uuid — the same bag `setNodeProps` writes. */
  bag: Record<string, Record<string, unknown>>;
  nodeMap: Map<string, CraftNode>;
  /** Page-scoped bag shared across event dispatches. */
  pageState: Record<string, unknown>;
  bump: () => void;
};

const collectNodes = (nodes: CraftNode[], into: Map<string, CraftNode>) => {
  for (const node of nodes) {
    into.set(node.uuid, node);
    for (const children of Object.values(node.slots || {}))
      collectNodes(children, into);
  }
};

/** `click` -> `onClick`, `update:modelValue` -> `onUpdateModelValue`. */
const reactEventProp = (on: string) =>
  "on" +
  on
    .split(":")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join("");

function CraftReactNode(props: {
  craftNode: CraftNode;
  resolver: CraftNodeResolver<unknown, CraftReactComponent>;
  nodeDataMap?: Record<string, CraftNodeDatasource | null>;
  eventsContext?: Record<string, unknown>;
  context: CraftNodePropsContext;
  runtime: TreeRuntime;
}): ReactElement | null {
  const { craftNode, resolver, nodeDataMap, eventsContext, context, runtime } =
    props;

  const [selfProps, setSelfProps] = useState<Record<string, unknown>>({});
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);

  const resolved = resolver.resolveNode(craftNode);
  if (!isVisible(craftNode) || !resolved) return null;

  // A resolver `component` may be a lazy loader in the Vue sense; React hosts
  // wrap theirs in `React.lazy` instead, so the value is used as-is.
  const component =
    (resolved.component as CraftReactComponent | undefined) ??
    resolved.componentName ??
    resolveNodeName(craftNode);

  const contextProps = resolveNodeContextProps(craftNode, context, resolver);

  const uuid = craftNode.uuid;
  const bag = runtime.bag;
  // A value captured from what a user typed stays readable as ctx.nodeValues
  // but is never bound back as a prop, as in the Vue renderer.
  const runtimeProps = { ...(bag[uuid] || {}) };
  if (capturedFor(bag).has(uuid)) delete runtimeProps.value;

  const handlers = buildNodeEventHandlers(
    craftNode,
    eventsContext || {},
    {
      getNodes: () => Object.fromEntries(runtime.nodeMap.entries()),
      getNode: (u) => runtime.nodeMap.get(u) ?? null,
      nodeValues: bag,
      setNodeProps: (u, patch) => {
        if ("value" in patch) capturedFor(bag).delete(u);
        bag[u] = { ...(bag[u] || {}), ...patch };
        runtime.bump();
      },
      setSelfProps: (patch) => setSelfProps((prev) => ({ ...prev, ...patch })),
      state: runtime.pageState,
      getData: () => context?.data,
    },
    {
      isBusy: () => busyRef.current,
      setBusy: (v) => {
        busyRef.current = v;
        setBusy(v);
      },
    },
  );

  const captureValue = (value: unknown) => {
    const captured = capturedFor(bag);
    const hostSet = "value" in (bag[uuid] || {}) && !captured.has(uuid);
    bag[uuid] = { ...(bag[uuid] || {}), value };
    if (!hostSet) captured.add(uuid);
  };

  const domValue = (e: unknown) =>
    (e as { target?: { value?: unknown } | null } | null)?.target?.value;

  const elementProps: Record<string, unknown> = {
    key: uuid,
    ...(resolved.defaultProps || {}),
    ...craftNode.props,
    ...contextProps,
    ...runtimeProps,
    ...selfProps,
    ...(busy ? { "aria-busy": "true" } : {}),
  };

  for (const [on, handler] of Object.entries(handlers)) {
    elementProps[reactEventProp(on)] = handler;
  }
  // Typed input is captured into nodeValues alongside any declared handler.
  const composeCapture = (
    name: string,
    capture: (...args: unknown[]) => void,
  ) => {
    const declared = elementProps[name] as
      ((...a: unknown[]) => void) | undefined;
    elementProps[name] = (...args: unknown[]) => {
      capture(...args);
      declared?.(...args);
    };
  };
  composeCapture("onInput", (e: unknown) => captureValue(domValue(e)));
  composeCapture("onChange", (e: unknown) => captureValue(domValue(e)));
  composeCapture("onUpdateModelValue", (v: unknown) => captureValue(v));

  const data = resolveNodeDatasource(craftNode, nodeDataMap, context?.data);
  const slotNodes = craftNode.slots || {};

  for (const slotName of renderableSlots(craftNode, resolved)) {
    const rendered = data?.type
      ? computeSlotChildren(data, slotNodes[slotName] || [], slotName).map(
          (item) =>
            createElement(CraftReactNode, {
              key: item.key,
              craftNode: item.craftNode,
              resolver,
              nodeDataMap,
              eventsContext,
              context: buildChildContext(
                craftNode,
                resolver,
                context,
                slotName,
                {},
                item.dataItem,
              ),
              runtime,
            }),
        )
      : (slotNodes[slotName] || []).map((child) =>
          createElement(CraftReactNode, {
            key: child.uuid,
            craftNode: child,
            resolver,
            nodeDataMap,
            eventsContext,
            context: buildChildContext(
              craftNode,
              resolver,
              context,
              slotName,
              {},
            ),
            runtime,
          }),
        );
    elementProps[slotName === "default" ? "children" : slotName] = rendered;
  }

  return createElement(
    component as ComponentType<Record<string, unknown>>,
    elementProps,
  ) as ReactElement;
}

/**
 * Renders a craft-core page tree with React: each node becomes a
 * `createElement` of its resolved component, named slots arrive as props of
 * that name and the default slot as `children`.
 */
export function CraftNodeTree(props: CraftNodeTreeProps): ReactElement {
  const resolver = useMemo(
    () =>
      props.resolver ||
      new CraftNodeResolver<unknown, CraftReactComponent>(
        props.resolverMap || {},
      ),
    [props.resolver, props.resolverMap],
  );
  const nodeMap = useMemo(() => {
    const map = new Map<string, CraftNode>();
    collectNodes(props.nodes, map);
    return map;
  }, [props.nodes]);
  const [, setVersion] = useState(0);
  const runtime = useRef<TreeRuntime>({
    bag: {},
    nodeMap,
    pageState: {},
    bump: () => setVersion((v) => v + 1),
  }).current;
  runtime.nodeMap = nodeMap;

  return createElement(
    Fragment,
    null,
    props.nodes.map((node) =>
      createElement(CraftReactNode, {
        key: node.uuid,
        craftNode: node,
        resolver,
        nodeDataMap: props.nodeDataMap,
        eventsContext: props.eventsContext,
        context: props.context || {},
        runtime,
      }),
    ),
  );
}
