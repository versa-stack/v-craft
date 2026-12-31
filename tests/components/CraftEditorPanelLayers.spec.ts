import { DOMWrapper, mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";
import CraftEditorPanelLayers from "../../src/components/CraftEditorPanelLayers.vue";
import CraftEditorPanelNodeLayer from "../../src/components/CraftEditorPanelNodeLayer.vue";
import { CraftNode } from "../../src/lib/craftNode";
import CraftNodeResolver from "../../src/lib/CraftNodeResolver";
import { freshStores } from "../helpers";

const tree = (): CraftNode => ({
  uuid: "canvas",
  componentName: "CraftCanvas",
  props: { componentName: "section" },
  slots: {
    default: [
      {
        uuid: "a",
        componentName: "TextA",
        props: {},
        slots: {},
        parentUuid: "canvas",
      },
      {
        uuid: "b",
        componentName: "TextB",
        props: {},
        slots: {},
        parentUuid: "canvas",
      },
    ],
  },
});

const mountPanel = () => {
  const { editor, provide } = freshStores();
  editor.setResolver(new CraftNodeResolver({}));
  editor.setNodes([tree()]);
  const panel = mount(CraftEditorPanelLayers, {
    global: {
      provide,
      components: { CraftEditorPanelNodeLayer },
    },
  });
  const layerOf = (name: string): DOMWrapper<Element> =>
    panel
      .findAll("li.v-craft-node-layer")
      .find(
        (li) => li.find(".v-craft-component-name").text() === name,
      ) as DOMWrapper<Element>;
  return { editor, panel, layerOf };
};

const canvasChildren = (editor: ReturnType<typeof mountPanel>["editor"]) =>
  editor.nodeMap.get("canvas")!.slots.default.map((n) => n.uuid);

describe("CraftEditorPanelLayers keyboard access", () => {
  it("makes each tree row tabbable", () => {
    const { panel } = mountPanel();

    const rows = panel.findAll("li.v-craft-node-layer");
    expect(rows.length).toBe(3);
    rows.forEach((row) => {
      expect(row.attributes("tabindex")).toBe("0");
    });
  });

  it("selects a node on Enter so the inspector shows it", async () => {
    const { editor, layerOf } = mountPanel();

    await layerOf("TextA").trigger("keydown", { key: "Enter" });

    expect(editor.selectedUuid).toBe("a");
  });

  it("deletes a node on Delete", async () => {
    const { editor, layerOf } = mountPanel();

    await layerOf("TextA").trigger("keydown", { key: "Delete" });

    expect(editor.nodeMap.get("a")).toBeUndefined();
    expect(canvasChildren(editor)).toEqual(["b"]);
  });

  it("moves a node among its siblings with the arrow keys", async () => {
    const { editor, panel, layerOf } = mountPanel();

    await layerOf("TextA").trigger("keydown", { key: "ArrowDown" });
    expect(canvasChildren(editor)).toEqual(["b", "a"]);

    await layerOf("TextA").trigger("keydown", { key: "ArrowUp" });
    expect(canvasChildren(editor)).toEqual(["a", "b"]);

    await layerOf("TextB").trigger("keydown", { key: "ArrowUp" });
    expect(canvasChildren(editor)).toEqual(["b", "a"]);
    expect(panel.findAll("li.v-craft-node-layer")).toHaveLength(3);
  });

  it("ignores keys pressed on the visibility button", async () => {
    const { editor, layerOf } = mountPanel();

    const button = layerOf("TextA").find("button");
    await button.trigger("keydown", { key: "Delete" });

    expect(editor.nodeMap.get("a")).toBeTruthy();
    expect(canvasChildren(editor)).toEqual(["a", "b"]);
  });
});
