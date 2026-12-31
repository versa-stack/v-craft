<template>
  <CraftEditorPanelLayout :blueprints="config.blueprintsLibrary">
    <template
      v-if="$slots['panel-layout']"
      #panel-layout="{ blueprints, deselectNodes }"
    >
      <slot
        name="panel-layout"
        :blueprints="blueprints"
        :deselect-nodes="deselectNodes"
      />
    </template>
    <template
      v-else
      #default
    >
      <CraftFrame
        :iframe="iframe"
        :resolver-map="config.resolverMap"
        @iframe-load="(iframe) => emit('iframeLoad', iframe)"
      >
        <slot />
      </CraftFrame>
    </template>
  </CraftEditorPanelLayout>
</template>

<script lang="ts" setup generic="T extends FormKitSchemaDefinition">
import { computed, inject, provide, ref, toRefs, watch } from "vue";
import { type CraftFrameIFrameProps } from "../lib/model";
import { type CraftNode } from "../lib/craftNode";
import CraftNodeResolver from "../lib/CraftNodeResolver";
import { CraftEditorConfig } from "../lib/model";
import {
  mergeRichTextContext,
  type RichTextContext,
} from "../lib/richText";
import { useEditor } from "../store/editor";
import { useIndicator } from "../store/indicator";
import CraftEditorPanelLayout from "./CraftEditorPanelLayout.vue";
import CraftFrame from "./CraftFrame.vue";
import { vCraftRichTextKey } from "./richTextContext";
import { FormKitSchemaDefinition } from '@formkit/core';

const props = defineProps<{
  config: CraftEditorConfig<T>;
  iframe?: CraftFrameIFrameProps;
  richText?: RichTextContext;
}>();

const emit = defineEmits<{
  (e: "nodeDragStart", n: CraftNode): void;
  (e: "nodeDragEnd"): void;
  (e: "iframeLoad", iframe: HTMLIFrameElement): void;
}>();

const editor = useEditor();
editor.setLinkResolver(props.config.resolveLink ?? null);
const indicator = useIndicator();

const { getDraggedNode } = toRefs(editor);

watch(getDraggedNode, (node) => {
  if (node) {
    emit("nodeDragStart", node);
    return;
  }
  emit("nodeDragEnd");
  indicator.hide();
});

const resolver = ref(
  props.config.resolver || new CraftNodeResolver(props.config.resolverMap),
);

provide("resolver", resolver);

const outerRichText = inject(vCraftRichTextKey, undefined);
provide(
  vCraftRichTextKey,
  computed(() => mergeRichTextContext(outerRichText?.value, props.richText)),
);
</script>
