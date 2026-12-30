import { defaultConfig, plugin } from "@formkit/vue";
import { enableAutoUnmount, mount } from "@vue/test-utils";
import { afterEach, expect, it, vi } from "vitest";
import { nextTick, ref } from "vue";
import CraftEditorPanelNodeSlotPropsSettings from "../../src/components/CraftEditorPanelNodeSlotPropsSettings.vue";
import CraftEditorPanelSettings from "../../src/components/CraftEditorPanelSettings.vue";
import CraftNodeResolver from "../../src/lib/CraftNodeResolver";
import { freshStores } from "../helpers";

enableAutoUnmount(afterEach);

it("offers conversion only when a local simple text node is selected", async () => {
  const { editor, provide } = freshStores();
  const text = { uuid: "text", componentName: "CraftComponentSimpleText", props: { content: "Hello" }, slots: {} };
  const linked = { ...text, uuid: "linked", link: { page: "page", node: "text" } };
  editor.setNodes([text, linked]);
  const panel = mount(CraftEditorPanelSettings, {
    global: {
      provide,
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
  expect(
    panel.findAll(".v-craft-actions button").map((button) => button.text()),
  ).toEqual(["Undo", "Convert to plain text"]);
});

it("undoes a conversion so the stored node equals the one before", async () => {
  const { editor, provide } = freshStores();
  const text = {
    uuid: "text",
    componentName: "CraftComponentSimpleText",
    props: { content: "Hello", componentName: "p" },
    slots: {},
  };
  editor.setNodes([text]);
  editor.selectNode(text);
  const panel = mount(CraftEditorPanelSettings, {
    global: {
      provide,
      stubs: ["CraftEditorPanelNodeSettings", "CraftEditorPanelNodeSlotPropsSettings", "CraftEditorPanelNodeDataSourceSettings"],
    },
  });
  await panel.get(".v-craft-actions button").trigger("click");
  expect(editor.selectedNode?.componentName).toBe("CraftComponentRichText");

  await panel.get(".v-craft-actions button").trigger("click");
  const restored = editor.nodeMap.get("text");
  expect(restored?.componentName).toBe("CraftComponentSimpleText");
  expect(restored).toEqual(text);
  expect(editor.undoRichTextConversion("text")).toBe(false);
});

it("warns about lost formatting before converting to plain text", async () => {
  const { editor, provide } = freshStores();
  const rich = {
    uuid: "rich",
    componentName: "CraftComponentRichText",
    props: {
      content: {
        type: "doc",
        content: [
          { type: "paragraph", content: [{ type: "text", text: "Hello", marks: [{ type: "bold" }] }] },
          { type: "paragraph", content: [{ type: "text", text: "World" }] },
        ],
      },
    },
    slots: {},
  };
  editor.setNodes([rich]);
  editor.selectNode(rich);
  const panel = mount(CraftEditorPanelSettings, {
    global: {
      provide,
      stubs: ["CraftEditorPanelNodeSettings", "CraftEditorPanelNodeSlotPropsSettings", "CraftEditorPanelNodeDataSourceSettings"],
    },
  });
  const buttons = () => panel.findAll(".v-craft-actions button").map((b) => b.text());

  expect(buttons()).toEqual(["Convert to plain text"]);
  await panel.get(".v-craft-actions button").trigger("click");
  expect(panel.get(".v-craft-confirm-convert p").text()).toBe("All formatting will be lost.");
  expect(buttons()).toEqual(["Convert", "Cancel"]);

  await panel.findAll(".v-craft-actions button")[1].trigger("click");
  expect(editor.selectedNode?.componentName).toBe("CraftComponentRichText");

  await panel.get(".v-craft-actions button").trigger("click");
  await panel.findAll(".v-craft-actions button")[0].trigger("click");
  const plain = editor.nodeMap.get("rich");
  expect(plain?.componentName).toBe("CraftComponentSimpleText");
  expect(plain?.props.content).toBe("Hello\n\nWorld");
  expect(plain?.props.componentName).toBe("p");
});

it("does not restore stripped slot bindings when editing a converted node", async () => {
  const { editor, provide } = freshStores();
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
      plugins: [[plugin, defaultConfig()]],
      components: { CraftEditorPanelNodeSlotPropsSettings },
      provide: { ...provide, resolver: ref(new CraftNodeResolver({})) },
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
