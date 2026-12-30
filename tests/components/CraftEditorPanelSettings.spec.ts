import { defaultConfig, plugin } from "@formkit/vue";
import { enableAutoUnmount, mount } from "@vue/test-utils";
import { createPinia } from "pinia";
import { afterEach, expect, it, vi } from "vitest";
import { nextTick, ref } from "vue";
import CraftEditorPanelNodeSlotPropsSettings from "../../src/components/CraftEditorPanelNodeSlotPropsSettings.vue";
import CraftEditorPanelSettings from "../../src/components/CraftEditorPanelSettings.vue";
import CraftNodeResolver from "../../src/lib/CraftNodeResolver";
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

it("does not restore stripped slot bindings when editing a converted node", async () => {
  const pinia = createPinia();
  const editor = useEditor(pinia);
  const text = {
    uuid: "text",
    componentName: "CraftComponentSimpleText",
    props: { content: "Hello" },
    slots: {},
    slotsPropsPropsMap: { default: { content: "$.title", class: "$.class" } },
  };
  editor.setNodes([{
    uuid: "list",
    componentName: "ScopedListComponent",
    props: {},
    slots: { default: [text] },
  }]);
  editor.selectNode(text);
  const panel = mount(CraftEditorPanelSettings, {
    global: {
      plugins: [pinia, [plugin, defaultConfig()]],
      components: { CraftEditorPanelNodeSlotPropsSettings },
      provide: { resolver: ref(new CraftNodeResolver({})) },
      stubs: ["CraftEditorPanelNodeSettings", "CraftEditorPanelNodeDataSourceSettings"],
    },
  });
  const mappings = panel.getComponent(CraftEditorPanelNodeSlotPropsSettings);
  const targets = () => mappings.findAll<HTMLInputElement>('input[placeholder="target prop"]')
    .map((input) => input.element.value);

  expect(targets()).toEqual(["content", "class"]);
  await panel.get(".v-craft-actions button[type=button]").trigger("click");
  expect(editor.selectedNode?.uuid).toBe(text.uuid);
  expect(editor.selectedNode?.componentName).toBe("CraftComponentRichText");
  expect(targets()).toEqual(["class"]);

  const updated = { default: { class: "$.style" } };
  await mappings.get("textarea").setValue("$.style");
  await vi.waitFor(() => expect(editor.selectedNode?.slotsPropsPropsMap).toEqual(updated));
  expect(mappings.emitted("update:slotsPropsPropsMap")?.at(-1)).toEqual([updated]);
});
