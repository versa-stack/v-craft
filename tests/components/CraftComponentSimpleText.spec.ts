import { enableAutoUnmount, mount } from "@vue/test-utils";
import { afterEach, expect, it } from "vitest";
import { computed, nextTick, ref } from "vue";
import CraftComponentSimpleText from "../../src/components/CraftComponentSimpleText.vue";
import { vCraftRichTextKey } from "../../src/components/richTextContext";
import { freshStores } from "../helpers";

enableAutoUnmount(afterEach);

function mountText(locale: string) {
  const { editor, provide } = freshStores();
  const node = {
    uuid: "t",
    componentName: "CraftComponentSimpleText",
    props: { content: "Start", translations: { de: "Anfang DE" } },
    slots: {},
  };
  const parent = { uuid: "p", componentName: "CraftCanvas", props: {}, slots: { default: [node] } };
  editor.setNodes([parent]);
  editor.enable();
  const wrapper = mount(CraftComponentSimpleText, {
    props: node.props,
    global: {
      provide: { ...provide, craftNode: ref(node), [vCraftRichTextKey as symbol]: computed(() => ({ locale })) },
    },
  });
  return { editor, wrapper };
}

it.each([
  ["de", "Anfang DE"],
  ["fr", "Start"],
])("shows the text of the site language %s", (locale, shown) => {
  expect(mountText(locale).wrapper.text()).toBe(shown);
});

it("leaves a stored `text` off the element it renders", () => {
  const node = {
    uuid: "t",
    componentName: "CraftComponentSimpleText",
    props: { componentName: "a", text: "replaced", content: "kept", title: "kept" },
    slots: {},
  };
  const wrapper = mount(CraftComponentSimpleText, {
    props: node.props,
    global: { provide: { craftNode: ref(node) } },
  });

  const link = wrapper.get("a");
  expect(link.text()).toBe("kept");
  expect(link.attributes("text")).toBeUndefined();
  expect(link.attributes("title")).toBe("kept");
});

it.each([
  ["de", { content: "Start", translations: { de: "Neu" } }],
  ["fr", { content: "Neu", translations: { de: "Anfang DE" } }],
])("writes an inline edit in %s to the text shown, in the page too", async (locale, props) => {
  const { editor, wrapper } = mountText(locale);
  await wrapper.trigger("dblclick");
  await nextTick();
  await wrapper.get("textarea").setValue("Neu");
  await wrapper.get("textarea").trigger("blur");

  expect(editor.nodeMap.get("t")?.props).toEqual(props);
  expect(editor.nodeMap.get("p")?.slots.default[0].props).toEqual(props);
});

it.each([
  ["de", { content: "Start", translations: { de: "Anfang DE" } }],
  ["fr", { content: "Start", translations: { de: "Anfang DE" } }],
])(
  "keeps the text in %s when the editor is disabled during inline editing",
  async (locale, props) => {
    const { editor, wrapper } = mountText(locale);
    await wrapper.trigger("dblclick");
    await nextTick();
    const textarea = wrapper.get("textarea").element;

    // Disabling the editor unmounts this tree, and browsers fire blur when a
    // focused element is removed; happy-dom does not, so dispatch it on the
    // detached textarea.
    wrapper.unmount();
    textarea.dispatchEvent(new FocusEvent("blur"));
    await nextTick();

    expect(editor.nodeMap.get("t")?.props).toEqual(props);
  },
);
