<template>
  <component
    :is="renderable(craftNode.link ? CraftLinkedNode : componentToRender)"
    v-if="granted && visible && resolver && (resolvedNode || craftNode.link)"
    ref="nodeRef"
    v-bind="craftNode.link ? { craftNode } : { ...bindNodeProps(componentToRender, { ...nodeProps, ...runtimeProps }, entry), ...busyAttrs }"
    v-on="finalEventHandlers"
  >
    <template
      v-for="slotName in availableSlots"
      :key="slotName"
      #[slotName]="slotProps"
    >
      <template v-if="!data?.type">
        <CraftNodeViewer
          v-for="childNode in slotNodes[slotName]"
          :key="childNode.uuid"
          :craft-node="childNode"
          :context="childContext(slotName, slotProps)"
        />
      </template>
      <template v-else>
        <CraftNodeViewer
          v-for="item in slotRows[slotName]"
          :key="item.key"
          row
          :craft-node="item.craftNode"
          :context="childContext(slotName, slotProps, item.dataItem)"
        />
      </template>
    </template>
  </component>
</template>

<script lang="ts" setup>
import { computed, onMounted, provide, ref, toRef } from "vue";
import { CraftNode, CraftNodeDatasource } from "../lib/craftNode";
import {
  buildChildContext,
  renderableSlots,
  resolveNodeDatasource,
  type CraftNodePropsContext,
} from "@versa-stack/craft-core";
import { useCraftNodeEvents } from "./composable/useCraftNodeEvents";
import CraftLinkedNode from "./CraftLinkedNode.vue";
import { useResolveCraftNode } from "./composable/useResolveCraftNode";
import { useNodeBoundary } from "./composable/useNodeBoundary";
import { useNodeBudget } from "./composable/useNodeBudget";
import { useCraftNodeWrapper } from "./composable/useCraftNodeWrapper";
import CraftNodeViewer from "./CraftNodeViewer.vue";
import { bindNodeProps, renderable } from "../lib/bindProps";

defineOptions({
  name: "CraftNodeViewer",
});

const props = defineProps<{
  craftNode: CraftNode;
  nodeDataMap?: Record<string, CraftNodeDatasource>;
  eventsContext?: Record<string, unknown>;
  context?: CraftNodePropsContext;
  /** One row of a data source, taken from the page's node budget by its slot. */
  row?: boolean;
}>();

const craftNode = toRef(props, "craftNode");
useNodeBoundary();
const { granted, rows } = useNodeBudget(props.row);
const { editor, visible } = useCraftNodeWrapper(craftNode);
const {
  resolvedNode,
  resolver,
  componentToRender,
  props: nodeProps,
  entry,
} = useResolveCraftNode(craftNode, () => props.context || {});

provide("resolver", resolver);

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

const data = computed(() =>
  resolveNodeDatasource(
    craftNode.value,
    props.nodeDataMap,
    props.context?.data,
    editor?.nodeDataMap,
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

const nodeRef = ref<HTMLElement | null>(null);

const { eventHandlers, busyAttrs } = useCraftNodeEvents(
  craftNode,
  props.eventsContext || editor?.eventsContext || {},
  {
    getNodes: () =>
      editor?.nodeMap
        ? (Object.fromEntries(editor.nodeMap.entries()) as Record<
            string,
            CraftNode
          >)
        : null,
    getNode: (uuid) => editor?.nodeMap.get(uuid) ?? null,
    nodeValues: editor?.nodeRuntimeProps,
    setNodeProps: (uuid, patch) => editor?.setNodeRuntimeProps(uuid, patch),
    state: editor?.pageState,
    getData: () => props.context?.data,
  },
  () => entry.value?.events,
);

const runtimeProps = computed(
  () => editor?.nodeRuntimeProps[craftNode.value.uuid] || {},
);

const captureNodeValue = (value: unknown) => {
  editor?.setNodeRuntimeProps(craftNode.value.uuid, { value });
};

const finalEventHandlers = computed(() => {
  const interactions = editor?.enabled ? {} : eventHandlers.value;
  const compose =
    <A extends unknown[]>(name: string, capture: (...args: A) => void) =>
    (...args: A) => {
      capture(...args);
      (interactions[name] as ((...a: unknown[]) => void) | undefined)?.(...args);
    };

  return {
    ...interactions,
    input: compose("input", (e: Event) =>
      captureNodeValue((e?.target as HTMLInputElement)?.value),
    ),
    change: compose("change", (e: Event) =>
      captureNodeValue((e?.target as HTMLInputElement)?.value),
    ),
    "update:modelValue": compose("update:modelValue", (value: unknown) =>
      captureNodeValue(value),
    ),
  };
});

onMounted(() => {
  if (nodeRef.value && craftNode.value && editor) {
    editor.setNodeRef(craftNode.value, nodeRef.value);
  }
});
</script>
