<template>
  <CraftNodeStatic
    v-for="craftNode in tree"
    :key="craftNode.uuid"
    :craft-node="craftNode"
    :node-map="nodeMap"
    :node-data-map="nodeDataMap"
    :events-context="eventsContext"
    :node-runtime-props="nodeRuntimeProps"
    :page-state="pageState"
  />
</template>

<script
  lang="ts"
  setup
  generic="T extends FormKitSchemaDefinition = FormKitSchemaDefinition"
>
import { computed, inject, provide, reactive, toRaw } from "vue";
import { buildCraftNodeTree } from "@versa-stack/craft-core";
import { provideNodeBudget } from "./composable/useNodeBudget";
import {
  CraftLinkResolver,
  CraftNode,
  CraftNodeDatasource,
} from "../lib/craftNode";
import CraftNodeResolver, {
  CraftNodeResolverMap,
} from "../lib/CraftNodeResolver";
import {
  mergeRichTextContext,
  type RichTextContext,
} from "../lib/richText";
import CraftNodeStatic from "./CraftNodeStatic.vue";
import { vCraftRichTextKey } from "./richTextContext";
import { FormKitSchemaDefinition } from "@formkit/core";

defineOptions({
  name: "CraftStaticRenderer",
});

const props = defineProps<{
  nodes: CraftNode[];
  resolverMap?: CraftNodeResolverMap<T>;
  resolver?: CraftNodeResolver<T>;
  nodeDataMap?: Record<string, CraftNodeDatasource>;
  eventsContext?: Record<string, unknown>;
  richText?: RichTextContext;
  resolveLink?: CraftLinkResolver;
}>();

const recurseNodes = (node: CraftNode, nm: Map<string, CraftNode>) => {
  nm.set(node.uuid, node);
  // A linked instance saved by the editor carries no slots.
  Object.entries(node.slots || {}).forEach(([_slot, children]) => {
    if (!children?.forEach) {
      return;
    }

    children.forEach((c) => recurseNodes(c, nm));
  });
};

// What is too deep or contains itself is left out before the page renders.
const tree = computed(() =>
  props.nodes.filter((node) => {
    if (!node || typeof node !== "object") return false;
    buildCraftNodeTree(toRaw(node));
    return true;
  }),
);
provideNodeBudget();

const nodeMap = computed(() => {
  const nm = new Map<string, CraftNode>();
  tree.value.forEach((n) => recurseNodes(n, nm));
  return nm;
});

const resolver = computed(
  () => props.resolver || new CraftNodeResolver(props.resolverMap),
);
provide("resolver", resolver);
provide("resolveLink", computed(() => props.resolveLink));
provide("nodeDataMap", props.nodeDataMap || {});
provide("eventsContext", props.eventsContext || {});
const outerRichText = inject(vCraftRichTextKey, undefined);
provide(
  vCraftRichTextKey,
  computed(() => mergeRichTextContext(outerRichText?.value, props.richText)),
);

/** Live runtime props written by event handlers or captured from value-bearing nodes, by uuid. */
const nodeRuntimeProps = reactive<Record<string, Record<string, unknown>>>({});
/** Page-scoped bag shared across event handlers, e.g. a pending flag. */
const pageState = reactive<Record<string, unknown>>({});
</script>
