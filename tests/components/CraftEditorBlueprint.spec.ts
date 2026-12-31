import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";
import { ref } from "vue";
import CraftEditorBlueprint from "../../src/components/CraftEditorBlueprint.vue";
import { CraftNode } from "../../src/lib/craftNode";
import CraftNodeResolver from "../../src/lib/CraftNodeResolver";
import { freshStores } from "../helpers";

const canvasNode = (children: CraftNode[] = []): CraftNode => ({
  uuid: "canvas",
  componentName: "CraftCanvas",
  props: { componentName: "section" },
  slots: { default: children },
});

const blueprintNode = (): CraftNode =>
  ({
    componentName: "CraftComponentSimpleText",
    props: { content: "hi" },
    slots: {},
  }) as CraftNode;

const mountBlueprint = (craftNode: CraftNode) => {
  const { editor, provide } = freshStores();
  const resolver = new CraftNodeResolver({});
  editor.setResolver(resolver);
  const wrapper = mount(CraftEditorBlueprint, {
    props: { craftNode },
    slots: { default: "<div>text</div>" },
    global: {
      provide: { ...provide, resolver: ref(resolver) },
    },
  });
  return { editor, wrapper };
};

describe("CraftEditorBlueprint keyboard access", () => {
  it("is tabbable and exposes a button role", () => {
    const { wrapper } = mountBlueprint(blueprintNode());

    expect(wrapper.attributes("tabindex")).toBe("0");
    expect(wrapper.attributes("role")).toBe("button");
  });

  it("adds the blueprint to the first canvas on Enter", async () => {
    const { editor, wrapper } = mountBlueprint(blueprintNode());
    editor.setNodes([canvasNode()]);

    await wrapper.trigger("keydown", { key: "Enter" });

    const canvas = editor.nodeMap.get("canvas");
    expect(canvas?.slots.default).toHaveLength(1);
    const added = canvas!.slots.default[0];
    expect(added.componentName).toBe("CraftComponentSimpleText");
    expect(added.uuid).toBeTruthy();
    expect(editor.selectedUuid).toBe(added.uuid);
  });

  it("adds the blueprint to the canvas of the selected node", async () => {
    const child: CraftNode = {
      uuid: "child",
      componentName: "CraftComponentSimpleText",
      props: {},
      slots: {},
    };
    const { editor, wrapper } = mountBlueprint(blueprintNode());
    editor.setNodes([canvasNode([child])]);
    editor.selectNode(editor.nodeMap.get("child")!);

    await wrapper.trigger("keydown", { key: " " });

    const canvas = editor.nodeMap.get("canvas");
    expect(canvas?.slots.default.map((n) => n.componentName)).toEqual([
      "CraftComponentSimpleText",
      "CraftComponentSimpleText",
    ]);
    expect(canvas?.slots.default).toHaveLength(2);
  });

  it("does nothing without a canvas", async () => {
    const { editor, wrapper } = mountBlueprint(blueprintNode());

    await wrapper.trigger("keydown", { key: "Enter" });

    expect(editor.nodeMap.size).toBe(0);
  });
});
