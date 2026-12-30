import { mount } from "@vue/test-utils";
import { defineComponent } from "vue";
import { describe, expect, it } from "vitest";
import {
  CraftNode,
  craftNodeInCanvas,
  craftNodeIsDraggable,
} from "../../src/lib/craftNode";
import { useEditor } from "../../src/store/editor";
import { freshStores } from "../helpers";

const canvas = (uuid: string): CraftNode => ({
  uuid,
  componentName: "CraftCanvas",
  props: { componentName: "div" },
  slots: {},
});

const child = (uuid: string, parentUuid: string): CraftNode => ({
  uuid,
  componentName: "CraftComponentSimpleText",
  props: {},
  slots: {},
  parentUuid,
});

describe("the public tree functions", () => {
  it("read the store the caller gives them, outside a render", () => {
    const { editor, provide } = freshStores();
    // The test's store must not be the default a stray useEditor() would find.
    expect(editor).not.toBe(useEditor());

    const Probe = defineComponent({ setup: () => () => null });
    mount(Probe, { global: { provide } });

    const p = canvas("p");
    const c = child("c", "p");
    editor.nodeMap.set("p", p);
    editor.nodeMap.set("c", c);

    // An event-handler call site: no setup, no render, no injection context.
    expect(craftNodeInCanvas(editor, c)).toBe(true);
    expect(craftNodeIsDraggable(editor, c)).toBe(true);
  });

  it("scopes a store per app, never the default", () => {
    let fromSetup: ReturnType<typeof useEditor> | undefined;
    const Probe = defineComponent({
      setup: () => {
        fromSetup = useEditor();
        return () => null;
      },
    });
    const wrapper = mount(Probe);
    const app = wrapper.vm.$.appContext.app;
    expect(fromSetup).toBeDefined();
    expect(fromSetup).not.toBe(useEditor());
    expect(useEditor(app)).toBe(fromSetup);
  });
});
