import {
  createElement,
  Fragment,
  useRef,
  useState,
  type ComponentType,
  type ReactElement,
  type ReactNode,
} from "react";
import {
  buildChildContext,
  craftNodeIsCanvas,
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
  bindableElement,
  bindableProps,
  storedName,
} from "@versa-stack/craft-core";
import { DOM_EVENT_PROPS, reactEventProp, domTargetValue } from "./domEvents";
import type { CraftReactComponent } from "./CraftNodeTree";

export type TreeRuntime = {
  /** Runtime prop patches by uuid — the same bag `setNodeProps` writes. */
  bag: Record<string, Record<string, unknown>>;
  nodeMap: Map<string, CraftNode>;
  /** Page-scoped bag shared across event dispatches. */
  pageState: Record<string, unknown>;
  bump: () => void;
};

const shallowEqual = (
  a: Record<string, unknown> | undefined,
  b: Record<string, unknown>,
): boolean => {
  if (!a) return false;
  const aKeys = Object.keys(a);
  const bKeys = Object.keys(b);
  return (
    aKeys.length === bKeys.length && aKeys.every((k) => Object.is(a[k], b[k]))
  );
};

export function CraftReactNode(props: {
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
  // What a person last typed into a controlled field; cleared when the host's
  // props change, as the Vue renderer's typedModel does.
  const [typed, setTyped] = useState<{
    name: string;
    value: unknown;
    gen: number;
  }>();
  const staticGen = useRef(0);
  const lastStatic = useRef<Record<string, unknown> | undefined>(undefined);
  const lastInitial = useRef<unknown>(undefined);

  // The node renders when the resolver knows its resolved name — for a canvas
  // that is the entry props.componentName names. A canvas without an entry
  // still renders: its props name the tag, and an unusable name leaves only
  // the children — the same fallback the Vue renderers apply.
  const resolvedNode = resolver.resolveNode(craftNode);
  if (!isVisible(craftNode) || (!resolvedNode && !craftNodeIsCanvas(craftNode)))
    return null;

  // `resolveComponent` honours a resolver's onResolveComponent hook and the
  // canvas' props.componentName; an entry without a component falls back to
  // its own name — a raw element tag — as in the Vue renderer. A canvas
  // renders the tag its props name; a stored name becomes an element only
  // through `bindableElement`, so "script" keeps its children and no tag.
  let component:
    CraftReactComponent | (() => Promise<CraftReactComponent>) | null =
    resolver.resolveComponent(craftNode) ??
    (craftNodeIsCanvas(craftNode)
      ? storedName(craftNode.props?.componentName)
      : resolvedNode?.componentName ?? storedName(craftNode.componentName));
  if (typeof component === "string") component = bindableElement(component);

  const contextProps = resolveNodeContextProps(craftNode, context, resolver);

  const uuid = craftNode.uuid;
  const bag = runtime.bag;

  const staticProps = {
    ...(resolvedNode?.defaultProps || {}),
    ...craftNode.props,
    ...contextProps,
  };
  if (!shallowEqual(lastStatic.current, staticProps)) {
    lastStatic.current = staticProps;
    staticGen.current += 1;
  }
  // A field the content or its data prefilled holds that value until someone
  // types, so an interaction reading ctx.nodeValues sees it too — seeded like
  // the Vue renderer's watchEffect.
  {
    const initial =
      staticProps.modelValue ?? staticProps.defaultValue ?? staticProps.value;
    const entry = bag[uuid] || {};
    if (
      initial !== undefined &&
      !("value" in entry && entry.value !== lastInitial.current)
    ) {
      bag[uuid] = { ...entry, value: initial };
      lastInitial.current = initial;
      capturedFor(bag).add(uuid);
    }
  }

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
    if (hostSet) {
      // A host-set value stays bound: re-render so the field follows typing.
      runtime.bump();
    } else {
      captured.add(uuid);
    }
  };

  const isElement = typeof component === "string";
  const boundProps = { ...staticProps, ...runtimeProps };
  // A controlled field shows what was typed until the host's props change;
  // otherwise it snaps back and its next commit resends the old value. A
  // component that emitted update:modelValue accepts modelValue by convention.
  const typedNow =
    typed &&
    typed.gen === staticGen.current &&
    (typed.name in boundProps || (!isElement && typed.name === "modelValue"))
      ? { [typed.name]: typed.value }
      : {};
  // Stored and data-mapped props bind only what an element may take — the
  // same bindableProps gate the Vue renderers use; a component receives the
  // props it could declare, with no element name to judge against.
  const elementProps: Record<string, unknown> = {
    key: uuid,
    ...bindableProps(
      {
        ...boundProps,
        ...typedNow,
        ...selfProps,
        ...(busy ? { "aria-busy": "true" } : {}),
      },
      () => false,
      isElement ? (component as string) : "",
    ),
  };
  // CraftCanvas' tag selector is an internal prop: Vue's CraftCanvas
  // component consumes it, another element would carry it lowercase; React
  // warns about the camelCase name, so it is deleted or lowercased.
  if (isElement && "componentName" in elementProps) {
    if (craftNodeIsCanvas(craftNode)) {
      delete elementProps["componentName"];
    } else {
      elementProps["componentname"] = elementProps["componentName"];
      delete elementProps["componentName"];
    }
  }

  for (const [on, handler] of Object.entries(handlers)) {
    const prop = reactEventProp(on);
    // A DOM element takes only props React knows; a custom component also
    // receives the `onX` props for the events it emits itself.
    if (!isElement || DOM_EVENT_PROPS[on]) elementProps[prop] = handler;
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
  const captureDom = (e: unknown) => {
    // A synthetic event (a select that emits change without a target) carries
    // no value; capturing it would erase the one update:modelValue just set.
    const { found, value } = domTargetValue(e);
    if (!found) return;
    captureValue(value);
    if ("value" in elementProps)
      setTyped({ name: "value", value, gen: staticGen.current });
  };
  const captureModel = (v: unknown) => {
    captureValue(v);
    setTyped({ name: "modelValue", value: v, gen: staticGen.current });
  };
  composeCapture("onInput", captureDom);
  composeCapture("onChange", captureDom);
  if (!isElement) composeCapture("onUpdateModelValue", captureModel);

  const data = resolveNodeDatasource(craftNode, nodeDataMap, context?.data);
  const slotNodes = craftNode.slots || {};
  // A slot the resolved component declares props for arrives as a function the
  // component calls with its slot props — the render-prop counterpart of a Vue
  // scoped slot. Other slots arrive as already-rendered nodes.
  const scopedSlotNames = new Set(
    Object.entries(resolver.getSlotsProps(craftNode) || {})
      .filter(([, keys]) => keys.length > 0)
      .map(([name]) => name),
  );

  const renderedSlots: ReactNode[] = [];
  for (const slotName of renderableSlots(craftNode, resolvedNode)) {
    const render = (slotProps: Record<string, unknown>) =>
      data?.type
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
                  slotProps,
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
                slotProps,
              ),
              runtime,
            }),
          );
    const slotContent =
      !isElement && scopedSlotNames.has(slotName)
        ? (slotProps: Record<string, unknown> = {}) => render(slotProps)
        : render({});
    elementProps[slotName === "default" ? "children" : slotName] = slotContent;
    renderedSlots.push(
      ...(typeof slotContent === "function" ? render({}) : slotContent),
    );
  }

  // A refused element name leaves only its children — Vue's ChildrenOnly.
  if (component === null)
    return createElement(Fragment, { key: uuid }, renderedSlots);

  return createElement(
    component as ComponentType<Record<string, unknown>>,
    elementProps,
  ) as ReactElement;
}
