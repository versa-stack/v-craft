import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { createElement, type ComponentType } from "react";
import { describe, expect, it, vi } from "vitest";
import type { CraftNode } from "@versa-stack/craft-core";
import { CraftNodeTree } from "../src/index";

const srcDir = join(fileURLToPath(import.meta.url), "../../src");

describe("package boundaries", () => {
  it("imports nothing from vue or v-craft", () => {
    for (const file of readdirSync(srcDir)) {
      const source = readFileSync(join(srcDir, file), "utf-8");
      expect(source, file).not.toMatch(/from\s+["']vue["']/);
      expect(source, file).not.toMatch(/@versa-stack\/v-craft/);
    }
  });
});

describe("interactions", () => {
  it("fires eventsContext.dispatch through React event props", async () => {
    const dispatch = vi.fn();
    const nodes: CraftNode[] = [
      {
        uuid: "btn",
        componentName: "Btn",
        props: { label: "Save" },
        slots: {},
        interactions: [{ on: "click" }],
      },
    ];
    const Btn: ComponentType<{ onClick?: () => void; label?: string }> = (p) =>
      createElement("button", { onClick: p.onClick }, p.label);
    const resolverMap = { a: { componentName: "Btn", component: Btn } };
    const host = document.createElement("div");
    document.body.appendChild(host);
    const root = createRoot(host);
    await act(async () => {
      root.render(
        createElement(CraftNodeTree, {
          nodes,
          resolverMap,
          eventsContext: { dispatch },
        }),
      );
    });
    await act(async () => {
      host
        .querySelector("button")!
        .dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(dispatch).toHaveBeenCalledTimes(1);
    const [node, name] = dispatch.mock.calls[0];
    expect(node.uuid).toBe("btn");
    expect(name).toBe("click");
  });
});
