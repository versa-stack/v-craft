<template>
  <div
    v-if="granted && linkVisible && linkedResolved === null"
    class="v-craft-linked-broken"
    :data-link-page="craftNode.link?.page"
  >
    Broken link: {{ craftNode.link?.page }} / {{ craftNode.link?.node }}
  </div>
  <CraftNodeStatic
    v-else-if="granted && linkVisible && linkedResolved"
    :craft-node="linkedResolved"
    :node-map="linkedNodeMap"
    :node-data-map="nodeDataMap"
    :events-context="eventsContext"
    :node-runtime-props="nodeRuntimeProps"
    :page-state="pageState"
  />
  <component
    :is="renderable(componentToRender)"
    v-else-if="
      granted &&
        !craftNode.link &&
        (craftNode.visible || craftNode.visible === undefined) &&
        resolver &&
        resolvedNode
    "
    ref="nodeRef"
    v-bind="{ ...bindNodeProps(componentToRender, finalProps, entry), ...busyAttrs }"
    v-on="finalEventHandlers"
  >
    <template
      v-for="slotName in availableSlots"
      :key="slotName"
      #[slotName]="slotProps"
    >
      <template v-if="!data?.type">
        <CraftNodeStatic
          v-for="childNode in slotNodes[slotName]"
          :key="childNode.uuid"
          :craft-node="childNode"
          :node-map="nodeMap"
          :node-data-map="nodeDataMap"
          :events-context="eventsContext"
          :node-runtime-props="nodeRuntimeProps"
          :page-state="pageState"
          :context="childContext(slotName, slotProps)"
        />
      </template>
      <template v-else>
        <CraftNodeStatic
          v-for="item in slotRows[slotName]"
          :key="item.key"
          row
          :craft-node="item.craftNode"
          :node-map="nodeMap"
          :node-data-map="nodeDataMap"
          :events-context="eventsContext"
          :node-runtime-props="nodeRuntimeProps"
          :page-state="pageState"
          :context="childContext(slotName, slotProps, item.dataItem)"
        />
      </template>
    </template>
  </component>
</template>

<script lang="ts" setup>
import {
  computed,
  provide,
  readonly,
  ref,
  toRaw,
  toRefs,
  watch,
  watchEffect,
} from "vue";
import { CraftNode, CraftNodeDatasource } from "../lib/craftNode";
import {
  buildChildContext,
  renderableSlots,
  resolveNodeDatasource,
  type CraftNodePropsContext,
} from "@versa-stack/craft-core";
import { useCraftNodeEvents } from "./composable/useCraftNodeEvents";
import { useCraftNodeLink } from "./composable/useCraftNodeLink";
import { useResolveCraftNode } from "./composable/useResolveCraftNode";
import { useNodeBoundary } from "./composable/useNodeBoundary";
import { useNodeBudget } from "./composable/useNodeBudget";
import CraftNodeStatic from "./CraftNodeStatic.vue";
import { bindNodeProps, renderable } from "../lib/bindProps";
import { capturedFor } from "../lib/capturedValues";

defineOptions({
  name: "CraftNodeStatic",
});

const props = defineProps<{
  craftNode: CraftNode;
  nodeMap: Map<string, CraftNode>;
  nodeDataMap?: Record<string, CraftNodeDatasource>;
  eventsContext?: Record<string, unknown>;
  nodeRuntimeProps?: Record<string, Record<string, unknown>>;
  pageState?: Record<string, unknown>;
  context?: CraftNodePropsContext;
  /** One row of a data source, taken from the page's node budget by its slot. */
  row?: boolean;
}>();

const { craftNode, nodeMap } = toRefs(props);
useNodeBoundary();
const { granted, rows } = useNodeBudget(props.row);
const {
  resolvedNode,
  resolver,
  componentToRender,
  props: nodeProps,
  defaultProps,
  entry,
} = useResolveCraftNode(craftNode, () => props.context || {});

provide("resolver", resolver);
provide("craftNode", readonly(craftNode.value));

const childContext = (
  slotName: string,
  slotProps: Record<string, unknown> = {},
  dataItem?: Record<string, unknown>,
) =>
  buildChildContext(
    craftNode.value,
    resolver?.value,
    props.context || {},
    slotName,
    slotProps,
    dataItem,
  );

const { linkVisible, linkedResolved, linkedNodeMap } =
  useCraftNodeLink(craftNode);

const data = computed(() =>
  resolveNodeDatasource(
    craftNode.value,
    props.nodeDataMap,
    props.context?.data,
  ),
);

const slotNodes = computed(() => {
  return craftNode.value.slots || {};
});

const availableSlots = computed(() =>
  renderableSlots(
    craftNode.value,
    resolver?.value?.resolveNode?.(craftNode.value),
  ),
);

const slotRows = rows(() => data.value, () => slotNodes.value);

const setNodeRuntimeProps = (uuid: string, patch: Record<string, unknown>) => {
  // The runtime map is shared by the whole tree and written in place by design.
  const runtime = props.nodeRuntimeProps;
  if (!runtime) return;
  if ("value" in patch) capturedFor(runtime).delete(uuid);
  runtime[uuid] = { ...(runtime[uuid] || {}), ...patch };
};

// A value captured from what a user typed is readable as ctx.nodeValues but
// never bound back as a prop: list siblings share the uuid, and a component
// whose value prop is modelValue (an input number) renders a stray `value` blank.
// A field whose value the host set keeps it bound and follows the typing, or
// dropping the bound value would blank the field.
const captureValue = (value: unknown) => {
  if (!props.nodeRuntimeProps) return;
  const uuid = craftNode.value.uuid;
  const captured = capturedFor(props.nodeRuntimeProps);
  const hostSet =
    "value" in (props.nodeRuntimeProps[uuid] || {}) && !captured.has(uuid);
  // Only a host-set value re-renders: a re-render resets a v-model field
  // (UInput) to its defaultValue, dropping the keystroke.
  // ponytail: captured values are not reactive; make them so if a page ever displays one live.
  const target = hostSet
    ? props.nodeRuntimeProps
    : toRaw(props.nodeRuntimeProps);
  target[uuid] = { ...(target[uuid] || {}), value };
  if (!hostSet) captured.add(uuid);
};

// A field the content or its data prefilled holds that value until someone
// types, so an interaction reading ctx.nodeValues sees it too.
// A later prefill replaces an earlier one, never what someone typed.
let lastInitial: unknown;
watchEffect(() => {
  if (!props.nodeRuntimeProps) return;
  const { modelValue, defaultValue, value } = {
    ...defaultProps.value,
    ...nodeProps.value,
  } as Record<string, unknown>;
  const initial = modelValue ?? defaultValue ?? value;
  const uuid = craftNode.value.uuid;
  const raw = toRaw(props.nodeRuntimeProps);
  const entry = raw[uuid] || {};
  if (
    initial === undefined ||
    ("value" in entry && entry.value !== lastInitial)
  )
    return;
  raw[uuid] = { ...entry, value: initial };
  lastInitial = initial;
  capturedFor(props.nodeRuntimeProps).add(uuid);
});

const selfProps = ref<Record<string, unknown>>({});

// A controlled field (bound modelValue) shows what was typed until the host
// re-renders its props; otherwise it snaps back and its next commit resends the old one.
const typedModel = ref<{ value: unknown }>();
watch(nodeProps, () => (typedModel.value = undefined));

const { eventHandlers, busyAttrs } = useCraftNodeEvents(
  craftNode,
  props.eventsContext || {},
  {
    getNodes: () => Object.fromEntries(nodeMap.value.entries()),
    getNode: (uuid) => nodeMap.value.get(uuid) ?? null,
    nodeValues: props.nodeRuntimeProps,
    setNodeProps: setNodeRuntimeProps,
    setSelfProps: (patch) => {
      selfProps.value = { ...selfProps.value, ...patch };
    },
    state: props.pageState,
    getData: () => props.context?.data,
  },
  () => entry.value?.events,
);

const finalProps = computed(() => {
  const uuid = craftNode.value.uuid;
  const runtime = { ...(props.nodeRuntimeProps?.[uuid] || {}) };
  if (props.nodeRuntimeProps && capturedFor(props.nodeRuntimeProps).has(uuid))
    delete runtime.value;
  const typed =
    ("modelValue" in nodeProps.value || "modelValue" in defaultProps.value) && typedModel.value
      ? { modelValue: typedModel.value.value }
      : {};
  return {
    ...nodeProps.value,
    ...runtime,
    ...typed,
    ...selfProps.value,
  };
});

// A synthetic event (Nuxt UI's USelect emits change with no target) carries
// no value; capturing it would erase the one update:modelValue just set.
const captureDomValue = (e: Event) => {
  const target = e?.target as HTMLInputElement | null;
  if (target && "value" in target) captureValue(target.value);
};

const finalEventHandlers = computed(() => {
  const compose =
    <A extends unknown[]>(name: string, capture: (...args: A) => void) =>
    (...args: A) => {
      capture(...args);
      (eventHandlers.value[name] as ((...a: unknown[]) => void) | undefined)?.(
        ...args,
      );
    };

  return {
    ...eventHandlers.value,
    input: compose("input", (e: Event) => captureDomValue(e)),
    change: compose("change", (e: Event) => captureDomValue(e)),
    "update:modelValue": compose("update:modelValue", (value: unknown) => {
      captureValue(value);
      typedModel.value = { value };
    }),
  };
});
</script>
