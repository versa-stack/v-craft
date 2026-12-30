<template>
  <component
    :is="renderable(craftNode.link ? CraftLinkedNode : componentToRender)"
    v-if="visible && resolver && (resolvedNode || craftNode.link)"
    ref="nodeRef"
    v-bind="
      craftNode.link
        ? { craftNode }
        : bindNodeProps(componentToRender, {
            ...nodeProps,
            ...runtimeProps,
            ...busyAttrs,
          })
    "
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
          v-for="item in computedChildren(slotNodes[slotName], slotName)"
          :key="item.key"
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
  computeSlotChildren,
  renderableSlots,
  resolveNodeDatasource,
  type CraftNodePropsContext,
} from "@versa-stack/craft-core";
import { useCraftNodeEvents } from "./composable/useCraftNodeEvents";
import CraftLinkedNode from "./CraftLinkedNode.vue";
import { useResolveCraftNode } from "./composable/useResolveCraftNode";
import { useCraftNodeWrapper } from "./composable/useCraftNodeWrapper";
import { bindNodeProps, renderable } from "../lib/bindProps";
import CraftNodeViewer from "./CraftNodeViewer.vue";

defineOptions({
  name: "CraftNodeViewer",
});

const props = defineProps<{
  craftNode: CraftNode;
  nodeDataMap?: Record<string, CraftNodeDatasource>;
  eventsContext?: Record<string, unknown>;
  context?: CraftNodePropsContext;
}>();

const craftNode = toRef(props, "craftNode");
const { editor, visible } = useCraftNodeWrapper(craftNode);
const {
  resolvedNode,
  resolver,
  componentToRender,
  props: nodeProps,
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

const computedChildren = (children: CraftNode[], slotName: string) =>
  computeSlotChildren(data.value, children, slotName);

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
);

const runtimeProps = computed(
  () => editor?.nodeRuntimeProps[craftNode.value.uuid] || {},
);

const captureNodeValue = (value: unknown) => {
  editor?.setNodeRuntimeProps(craftNode.value.uuid, { value });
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
