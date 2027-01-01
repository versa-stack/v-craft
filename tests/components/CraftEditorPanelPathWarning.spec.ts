import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";
import CraftEditorPanelNodeSlotPropsSettings from "../../src/components/CraftEditorPanelNodeSlotPropsSettings.vue";
import { freshStores } from "../helpers";

describe("a path an author writes", () => {
  it.each([
    ["$.item.name", false],
    ["$..name", true],
  ])("%s is shown as wrong: %s", (path, wrong) => {
    const craftNode = { uuid: "1", componentName: "Card", props: {}, slots: {}, slotsPropsPropsMap: { data: { title: path } } };
    const wrapper = mount(CraftEditorPanelNodeSlotPropsSettings, {
      props: { craftNode },
      global: { stubs: { FormKit: true }, provide: freshStores().provide },
    });
    expect(wrapper.find('[role="alert"]').exists()).toBe(wrong);
  });
});
