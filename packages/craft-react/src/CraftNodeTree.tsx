import {
  createElement,
  useContext,
  useMemo,
  useRef,
  useState,
  type ComponentType,
  type ReactElement,
} from "react";
import {
  CraftNode,
  CraftNodeDatasource,
  CraftNodePropsContext,
  CraftNodeResolver,
  CraftNodeResolverMap,
  mergeRichTextContext,
  type RichTextContext,
} from "@versa-stack/craft-core";
import { CraftRichTextContext } from "./richTextContext";
import { CraftReactNode, type TreeRuntime } from "./CraftReactNode";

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

const collectNodes = (nodes: CraftNode[], into: Map<string, CraftNode>) => {
  for (const node of nodes) {
    into.set(node.uuid, node);
    for (const children of Object.values(node.slots || {}))
      collectNodes(children, into);
  }
};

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
