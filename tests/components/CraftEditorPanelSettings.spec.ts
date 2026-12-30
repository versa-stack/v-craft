import { enableAutoUnmount, mount } from "@vue/test-utils";
import { createPinia } from "pinia";
import { afterEach, expect, it } from "vitest";
import { nextTick } from "vue";
import CraftEditorPanelSettings from "../../src/components/CraftEditorPanelSettings.vue";
import { useEditor } from "../../src/store/editor";

enableAutoUnmount(afterEach);

it("offers conversion only when a local simple text node is selected", async () => {
  const pinia = createPinia();
  const editor = useEditor(pinia);
  const text = { uuid: "text", componentName: "CraftComponentSimpleText", props: { content: "Hello" }, slots: {} };
  const linked = { ...text, uuid: "linked", link: { page: "page", node: "text" } };
  editor.setNodes([text, linked]);
  const panel = mount(CraftEditorPanelSettings, {
    global: {
      plugins: [pinia],
      stubs: ["CraftEditorPanelNodeSettings", "CraftEditorPanelNodeSlotPropsSettings", "CraftEditorPanelNodeDataSourceSettings"],
    },
  });
  const action = () => panel.find(".v-craft-actions button");

  expect(action().exists()).toBe(false);
  editor.selectNode(linked);
  await nextTick();
  expect(action().exists()).toBe(false);
  editor.selectNode(text);
  await nextTick();
  expect(action().text()).toBe("Convert to rich text");
  await action().trigger("click");
  expect(editor.selectedNode?.componentName).toBe("CraftComponentRichText");
  expect(action().exists()).toBe(false);
});
