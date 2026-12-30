import { defaultConfig, plugin } from "@formkit/vue";
import { enableAutoUnmount, mount } from "@vue/test-utils";
import { afterEach, expect, it, vi } from "vitest";
import { nextTick, ref } from "vue";
import CraftEditorPanelNodeSettings from "../../src/components/CraftEditorPanelNodeSettings.vue";
import CraftEditorPanelForm from "../../src/components/CraftEditorPanelForm.vue";
import CraftEditorPanelNodeSlotPropsSettings from "../../src/components/CraftEditorPanelNodeSlotPropsSettings.vue";
import CraftEditorPanelSettings from "../../src/components/CraftEditorPanelSettings.vue";
import CraftNodeResolver from "../../src/lib/CraftNodeResolver";
import { defaultResolvers } from "../../src/resolvers/default";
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
  ).toEqual(["Convert to plain text"]);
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

const inspector = (nodes: Parameters<ReturnType<typeof freshStores>["editor"]["setNodes"]>[0]) => {
  const { editor, provide } = freshStores();
  editor.setNodes(nodes);
  editor.selectNode(editor.nodeMap.get(nodes[0].uuid)!);
  const panel = mount(CraftEditorPanelSettings, {
    attachTo: document.body,
    global: {
      plugins: [[plugin, defaultConfig()]],
      components: { CraftEditorPanelNodeSettings, CraftEditorPanelForm },
      provide: { ...provide, resolver: ref(new CraftNodeResolver(defaultResolvers)) },
      stubs: ["CraftEditorPanelNodeSlotPropsSettings", "CraftEditorPanelNodeDataSourceSettings"],
    },
  });
  return { editor, panel };
};
/** Longer than the form takes to commit an input and pass it on. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 200));
const text = (uuid: string, content: string) => ({
  uuid,
  componentName: "CraftComponentSimpleText",
  props: { content, componentName: "h2" },
  slots: {},
});

it("brings the same text and heading level back, with the property form open", async () => {
  const { editor, panel } = inspector([text("a", "Title")]);
  const press = async (label: string) => {
    await panel.findAll(".v-craft-actions button").find((b) => b.text() === label)!.trigger("click");
    await settle();
  };
  await settle();
  await press("Convert to rich text");
  await press("Convert to plain text");
  await press("Convert");

  expect(editor.nodeMap.get("a")?.componentName).toBe("CraftComponentSimpleText");
  expect(editor.nodeMap.get("a")?.props).toEqual({ content: "Title", componentName: "h2" });
});

it("keeps a change made outside the form when another field is typed", async () => {
  const { editor, panel } = inspector([text("a", "Before")]);
  await settle();
  editor.replaceNode("a", text("a", "After"));
  await settle();
  await panel.get('input[name="class"]').setValue("lead");
  await settle();

  expect(editor.nodeMap.get("a")?.props).toMatchObject({ content: "After", class: "lead" });
  expect(panel.get<HTMLTextAreaElement>("textarea").element.value).toBe("After");
});

it("never writes the form of one node onto the node selected next", async () => {
  const { editor, panel } = inspector([text("a", "First"), text("b", "Second")]);
  await settle();
  await panel.get('input[name="class"]').setValue("lead");
  await new Promise((resolve) => setTimeout(resolve, 30));
  editor.selectNode(editor.nodeMap.get("b")!);
  await settle();

  expect(editor.nodeMap.get("b")?.props).toEqual({ content: "Second", componentName: "h2" });
});
