<template>
  <div
    v-if="linkVisible && linkedResolved === null"
    class="v-craft-linked-broken"
    :data-link-page="craftNode.link?.page"
  >
    Broken link: {{ craftNode.link?.page }} / {{ craftNode.link?.node }}
  </div>
  <CraftNodeStatic
    v-else-if="linkVisible && linkedResolved"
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
      !craftNode.link &&
        (craftNode.visible || craftNode.visible === undefined) &&
        resolver &&
        resolvedNode
    "
    ref="nodeRef"
    v-bind="bindNodeProps(componentToRender, finalProps)"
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
          :context="buildChildContext(slotName, slotProps)"
        />
      </template>
      <template v-else>
        <CraftNodeStatic
          v-for="item in computedChildren(slotNodes[slotName], slotName)"
          :key="item.key"
          :craft-node="item.craftNode"
          :node-map="nodeMap"
          :node-data-map="nodeDataMap"
          :events-context="eventsContext"
          :node-runtime-props="nodeRuntimeProps"
          :page-state="pageState"
          :context="buildChildContext(slotName, slotProps, item.dataItem)"
        />
      </template>
    </template>
  </component>
</template>

<script lang="ts" setup>
import { computed, provide, readonly, ref, toRaw, toRefs, watch, watchEffect } from "vue";
import {
  CraftNode,
  CraftNodeDatasource,
  craftNodeIsCanvas,
  itemsDatasource,
} from "../lib/craftNode";
import { useCraftNodeEvents } from "./composable/useCraftNodeEvents";
import { useCraftNodeLink } from "./composable/useCraftNodeLink";
import { useResolveCraftNode } from "./composable/useResolveCraftNode";
import { CraftNodePropsContext } from "./composable/useResolveCraftNodeProps";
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
}>();

const { craftNode, nodeMap } = toRefs(props);
const { resolvedNode, resolver, componentToRender, props: nodeProps } =
  useResolveCraftNode(craftNode, () => props.context || {});

provide("resolver", resolver);
provide("craftNode", readonly(craftNode.value));

const buildChildContext = (
  slotName: string,
  slotProps: Record<string, unknown> = {},
  dataItem?: Record<string, unknown>,
): CraftNodePropsContext => {
  const allowedKeys = resolver?.value?.getSlotsProps?.(craftNode.value)?.[slotName];
  const bucket = allowedKeys
    ? Object.fromEntries(
        allowedKeys
          .filter((key) => key in slotProps)
          .map((key) => [key, slotProps[key]]),
      )
    : slotProps;

  const context: CraftNodePropsContext = {
    ...(props.context || {}),
    [slotName]: bucket,
  };

  if (dataItem !== undefined) {
    context.data = dataItem;
  }

  return context;
};

const { linkVisible, linkedResolved, linkedNodeMap } =
  useCraftNodeLink(craftNode);

const data = computed(() => {
  return (
    props.nodeDataMap?.[craftNode.value.uuid] ||
    itemsDatasource(craftNode.value, props.context?.data) ||
    null
  );
});

const slotNodes = computed(() => {
  return craftNode.value.slots || {};
});

const isCanvas = computed(() => craftNodeIsCanvas(craftNode.value));

const availableSlots = computed(() => {
  if (!shouldRenderSlots.value) {
    return [];
  }
  const slots: string[] = [];
  const resolved = resolver?.value?.resolveNode?.(craftNode.value);
  const resolverSlots = resolved?.slots;
  if (resolverSlots && resolverSlots.length > 0) {
    // An empty named slot is not passed: a layout that sizes itself by the
    // slots it gets (UPage's columns) would reserve room for nothing.
    slots.push(...resolverSlots.filter((s) => s === "default" || (slotNodes.value[s]?.length ?? 0) > 0));
  } else {
    slots.push("default");
  }
  return slots;
});

const shouldRenderSlots = computed(() => {
  if (isCanvas.value) return true;
  return Object.values(slotNodes.value).some((children) => children.length > 0);
});

const computedChildren = (children: CraftNode[], slotName: string) => {
  if (!data.value) return [];
  if (data.value.slotName && data.value.slotName !== slotName) return [];
  return computeDataNodes(data.value, children);
};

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
  const hostSet = "value" in (props.nodeRuntimeProps[uuid] || {}) && !captured.has(uuid);
  // Only a host-set value re-renders: a re-render resets a v-model field
  // (UInput) to its defaultValue, dropping the keystroke.
  // ponytail: captured values are not reactive; make them so if a page ever displays one live.
  const target = hostSet ? props.nodeRuntimeProps : toRaw(props.nodeRuntimeProps);
  target[uuid] = { ...(target[uuid] || {}), value };
  if (!hostSet) captured.add(uuid);
};

// A field the content or its data prefilled holds that value until someone
// types, so an interaction reading ctx.nodeValues sees it too.
// A later prefill replaces an earlier one, never what someone typed.
let lastInitial: unknown;
watchEffect(() => {
  if (!props.nodeRuntimeProps) return;
  const { modelValue, defaultValue, value } = nodeProps.value as Record<string, unknown>;
  const initial = modelValue ?? defaultValue ?? value;
  const uuid = craftNode.value.uuid;
  const raw = toRaw(props.nodeRuntimeProps);
  const entry = raw[uuid] || {};
  if (initial === undefined || ("value" in entry && entry.value !== lastInitial)) return;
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
);

const finalProps = computed(() => {
  const uuid = craftNode.value.uuid;
  const runtime = { ...(props.nodeRuntimeProps?.[uuid] || {}) };
  if (props.nodeRuntimeProps && capturedFor(props.nodeRuntimeProps).has(uuid)) delete runtime.value;
  const typed = "modelValue" in nodeProps.value && typedModel.value ? { modelValue: typedModel.value.value } : {};
  return { ...nodeProps.value, ...runtime, ...typed, ...selfProps.value, ...busyAttrs.value };
});

// A synthetic event (Nuxt UI's USelect emits change with no target) carries
// no value; capturing it would erase the one update:modelValue just set.
const captureDomValue = (e: Event) => {
  const target = e?.target as HTMLInputElement | null;
  if (target && "value" in target) captureValue(target.value);
};

const finalEventHandlers = computed(() => {
  const compose = <A extends unknown[]>(name: string, capture: (...args: A) => void) => (...args: A) => {
    capture(...args);
    (eventHandlers.value[name] as ((...a: unknown[]) => void) | undefined)?.(...args);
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

type ComputedDataNode = {
  key: string;
  craftNode: CraftNode;
  dataItem: Record<string, unknown>;
};

const computeDataNodes = (
  data: CraftNodeDatasource,
  children: CraftNode[],
): ComputedDataNode[] => {
  if (data.type === "single") {
    return children.map((childNode) => ({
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
    if (!data.list) return [];

    return children.reduce((acc, childNode) => {
      return acc.concat(
        //@ts-expect-error - data.list is only present on the list-typed union member
        data.list.map((item, index) => ({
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
    }, [] as ComputedDataNode[]);
  }

  return [];
};
</script>
