import { mount } from "@vue/test-utils";
import { plugin, defaultConfig } from "@formkit/vue";
import { freshStores } from "../helpers";
import { v4 as uuidv4 } from "uuid";
import { computed } from "vue";
import { beforeEach, describe, expect, it } from "vitest";
import CraftEditorPanelSettings from "../../src/components/CraftEditorPanelSettings.vue";
import CraftEditorPanelNodeSettings from "../../src/components/CraftEditorPanelNodeSettings.vue";
import CraftEditorPanelNodeSlotPropsSettings from "../../src/components/CraftEditorPanelNodeSlotPropsSettings.vue";
import CraftEditorPanelNodeDataSourceSettings from "../../src/components/CraftEditorPanelNodeDataSourceSettings.vue";
import CraftEditorPanelForm from "../../src/components/CraftEditorPanelForm.vue";
import CraftComponentSimpleText from "../../src/components/CraftComponentSimpleText.vue";
import CraftNodeResolver from "../../src/lib/CraftNodeResolver";
import { CraftNode } from "../../src/lib/craftNode";
import { defaultResolvers } from "../../src/resolvers/default";
import type { useEditor } from "../../src/store/editor";

const resolver = computed(
  () =>
    new CraftNodeResolver({
      CraftComponentSimpleText: {
        ...defaultResolvers.CraftComponentSimpleText,
        component: CraftComponentSimpleText,
      },
      TitleComponent: {
        componentName: "TitleComponent",
        defaultProps: { title: "Default title", subtitle: "Default subtitle" },
        propsSchema: [
          { $formkit: "text", label: "Title", name: "title" },
          { $formkit: "text", label: "Subtitle", name: "subtitle" },
        ],
      },
      FallbackComponent: {
        componentName: "FallbackComponent",
        propsSchema: [
          {
            $formkit: "select",
            label: "Kind",
            name: "kind",
            options: ["alpha", "beta"],
          },
          { $formkit: "text", label: "Label", name: "label" },
        ],
      },
      CraftCanvas: { componentName: "CraftCanvas" },
    }),
);

let stores: ReturnType<typeof freshStores>;

const mountPanel = () =>
  mount(CraftEditorPanelSettings, {
    global: {
      plugins: [[plugin, defaultConfig()]],
      provide: { ...stores.provide, resolver },
      // The library registers its components globally; the panel template
      // references them without local imports.
      components: {
        CraftEditorPanelNodeSettings,
        CraftEditorPanelNodeSlotPropsSettings,
        CraftEditorPanelNodeDataSourceSettings,
        CraftEditorPanelForm,
      },
    },
  });

// FormKit inputs debounce their value commit and the panel debounces the
// update emit again, so assertions wait past both.
const waitForDebounce = () => new Promise((resolve) => setTimeout(resolve, 120));

describe("CraftEditorPanelNodeSettings", () => {
  let editor: ReturnType<typeof useEditor>;

  const setUp = (node: CraftNode): CraftNode => {
    const canvas: CraftNode = {
      uuid: uuidv4(),
      componentName: "CraftCanvas",
      props: { componentName: "div" },
      slots: { default: [node] },
    };
    editor.setNodes([canvas]);
    const stored = editor.nodeMap.get(node.uuid)!;
    editor.selectNode(stored);
    return stored;
  };

  beforeEach(() => {
    stores = freshStores();
    editor = stores.editor;
  });

  it("writes only the edited prop, not fields FormKit filled in", async () => {
    const node = setUp({
      uuid: uuidv4(),
      componentName: "CraftComponentSimpleText",
      props: { content: "Original" },
      slots: {},
    });

    const wrapper = mountPanel();
    await waitForDebounce();

    // The select shows the effective value (the component's own default),
    // not the first option.
    const componentNameSelect = wrapper.find('select[name="componentName"]');
    const selected = componentNameSelect.element.querySelector(
      "option[selected]",
    ) as HTMLOptionElement;
    expect(selected?.value).toBe("div");

    await wrapper.find('input[name="class"]').setValue("lead");
    await waitForDebounce();

    expect(editor.nodeMap.get(node.uuid)!.props).toEqual({
      content: "Original",
      class: "lead",
    });
  });

  it("shows resolver defaultProps and writes only the edited field", async () => {
    const node = setUp({
      uuid: uuidv4(),
      componentName: "TitleComponent",
      props: {},
      slots: {},
    });

    const wrapper = mountPanel();
    await waitForDebounce();

    const inputs = wrapper.findAll("input");
    expect((inputs[0].element as HTMLInputElement).value).toBe("Default title");
    expect((inputs[1].element as HTMLInputElement).value).toBe(
      "Default subtitle",
    );

    await inputs[0].setValue("New title");
    await waitForDebounce();

    expect(editor.nodeMap.get(node.uuid)!.props).toEqual({
      title: "New title",
    });
  });

  it("does not write a select's first-option fallback when another field is edited", async () => {
    const node = setUp({
      uuid: uuidv4(),
      componentName: "FallbackComponent",
      props: {},
      slots: {},
    });

    const wrapper = mountPanel();
    await waitForDebounce();

    await wrapper.find('input[name="label"]').setValue("Name");
    await waitForDebounce();

    expect(editor.nodeMap.get(node.uuid)!.props).toEqual({ label: "Name" });

    // And the select itself still writes through when the author uses it.
    await wrapper.find('select[name="kind"]').setValue("beta");
    await waitForDebounce();

    expect(editor.nodeMap.get(node.uuid)!.props).toEqual({
      label: "Name",
      kind: "beta",
    });
  });
});
