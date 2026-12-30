import {
  createElement,
  Fragment,
  useContext,
  useMemo,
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
  CraftNodeResolverMap,
  bindableElement,
  bindableProps,
  mergeRichTextContext,
  storedName,
  type RichTextContext,
} from "@versa-stack/craft-core";
import { CraftRichTextContext } from "./richTextContext";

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
  /** Site-wide rich text settings — language, colours, fonts — merged over an
   * outer `CraftRichTextContext` and read by `RichTextView` inside the tree. */
  richText?: RichTextContext;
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

/**
 * Native events React exposes as camel-cased props. Names absent here keep the
 * `on` + PascalCase convention (`update:modelValue` -> `onUpdateModelValue`),
 * which component props follow; DOM elements get only props React knows.
 */
const DOM_EVENT_PROPS: Record<string, string> = {
  animationcancel: "onAnimationCancel",
  animationend: "onAnimationEnd",
  animationiteration: "onAnimationIteration",
  animationstart: "onAnimationStart",
  auxclick: "onAuxClick",
  beforeinput: "onBeforeInput",
  beforetoggle: "onBeforeToggle",
  blur: "onBlur",
  cancel: "onCancel",
  canplay: "onCanPlay",
  canplaythrough: "onCanPlayThrough",
  change: "onChange",
  click: "onClick",
  close: "onClose",
  compositionend: "onCompositionEnd",
  compositionstart: "onCompositionStart",
  compositionupdate: "onCompositionUpdate",
  contextlost: "onContextLost",
  contextmenu: "onContextMenu",
  contextrestored: "onContextRestored",
  copy: "onCopy",
  cuechange: "onCueChange",
  cut: "onCut",
  dblclick: "onDoubleClick",
  drag: "onDrag",
  dragend: "onDragEnd",
  dragenter: "onDragEnter",
  dragexit: "onDragExit",
  dragleave: "onDragLeave",
  dragover: "onDragOver",
  dragstart: "onDragStart",
  drop: "onDrop",
  durationchange: "onDurationChange",
  emptied: "onEmptied",
  encrypted: "onEncrypted",
  ended: "onEnded",
  error: "onError",
  focus: "onFocus",
  fullscreenchange: "onFullScreenChange",
  fullscreenerror: "onFullScreenError",
  gotpointercapture: "onGotPointerCapture",
  input: "onInput",
  invalid: "onInvalid",
  keydown: "onKeyDown",
  keypress: "onKeyPress",
  keyup: "onKeyUp",
  load: "onLoad",
  loadeddata: "onLoadedData",
  loadedmetadata: "onLoadedMetadata",
  loadstart: "onLoadStart",
  lostpointercapture: "onLostPointerCapture",
  mousedown: "onMouseDown",
  mouseenter: "onMouseEnter",
  mouseleave: "onMouseLeave",
  mousemove: "onMouseMove",
  mouseout: "onMouseOut",
  mouseover: "onMouseOver",
  mouseup: "onMouseUp",
  paste: "onPaste",
  pause: "onPause",
  play: "onPlay",
  playing: "onPlaying",
  pointercancel: "onPointerCancel",
  pointerdown: "onPointerDown",
  pointerenter: "onPointerEnter",
  pointerleave: "onPointerLeave",
  pointermove: "onPointerMove",
  pointerout: "onPointerOut",
  pointerover: "onPointerOver",
  pointerup: "onPointerUp",
  progress: "onProgress",
  ratechange: "onRateChange",
  reset: "onReset",
  resize: "onResize",
  scroll: "onScroll",
  scrollend: "onScrollEnd",
  securitypolicyviolation: "onSecurityPolicyViolation",
  seeked: "onSeeked",
  seeking: "onSeeking",
  select: "onSelect",
  slotchange: "onSlotChange",
  stalled: "onStalled",
  submit: "onSubmit",
  suspend: "onSuspend",
  timeupdate: "onTimeUpdate",
  toggle: "onToggle",
  touchcancel: "onTouchCancel",
  touchend: "onTouchEnd",
  touchmove: "onTouchMove",
  touchstart: "onTouchStart",
  transitioncancel: "onTransitionCancel",
  transitionend: "onTransitionEnd",
  transitionrun: "onTransitionRun",
  transitionstart: "onTransitionStart",
  volumechange: "onVolumeChange",
  waiting: "onWaiting",
  wheel: "onWheel",
};

const reactEventProp = (on: string) =>
  DOM_EVENT_PROPS[on] ??
  "on" +
    on
      .split(/[:-]/)
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join("");

/** The value a DOM event carries, or undefined when it has no `target.value`. */
const domTargetValue = (e: unknown): { found: boolean; value?: unknown } => {
  const target = (e as { target?: unknown } | null)?.target;
  return target && typeof target === "object" && "value" in target
    ? { found: true, value: (target as { value: unknown }).value }
    : { found: false };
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

  // The node renders only when the resolver knows its name — the same gate
  // the Vue renderers apply (`resolver.resolve(craftNode.componentName)`).
  const resolvedNode = resolver.resolve(craftNode.componentName);
  if (!isVisible(craftNode) || !resolvedNode) return null;

  // Slots and defaultProps come from the node's resolved entry — for a
  // canvas that is the entry named by props.componentName.
  const resolved = resolver.resolveNode(craftNode) ?? resolvedNode;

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
      : resolvedNode.componentName);
  if (typeof component === "string") component = bindableElement(component);

  const contextProps = resolveNodeContextProps(craftNode, context, resolver);

  const uuid = craftNode.uuid;
  const bag = runtime.bag;

  const staticProps = {
    ...(resolvedNode.defaultProps || {}),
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
  for (const slotName of renderableSlots(craftNode, resolved)) {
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

  // The `richText` prop merges over an outer context, as the Vue renderers
  // merge their prop over the injected site context.
  const outer = useContext(CraftRichTextContext);
  const richText = useMemo(
    () => mergeRichTextContext(outer, props.richText),
    [outer, props.richText],
  );

  return createElement(
    CraftRichTextContext.Provider,
    { value: richText },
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
