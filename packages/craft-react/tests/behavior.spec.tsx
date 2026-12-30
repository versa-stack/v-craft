import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { createElement, type ComponentType } from "react";
import { describe, expect, it, vi } from "vitest";
import { CraftNodeResolver, type CraftNode } from "@versa-stack/craft-core";
import { CraftNodeTree, type CraftReactComponent } from "../src/index";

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

  it("honours a resolver's onResolveComponent hook", async () => {
    const nodes: CraftNode[] = [
      { uuid: "n", componentName: "Real", props: {}, slots: {} },
    ];
    const Real: CraftReactComponent = () => createElement("i", null, "real");
    const Swapped: CraftReactComponent = () =>
      createElement("b", null, "swapped");
    const resolver = new CraftNodeResolver<unknown, CraftReactComponent>({
      a: { componentName: "Real", component: Real },
    });
    resolver.onResolveComponent((node, defaultResolver) =>
      node.componentName === "Real"
        ? Swapped
        : defaultResolver(node.componentName),
    );
    const host = document.createElement("div");
    document.body.appendChild(host);
    const root = createRoot(host);
    await act(async () => {
      root.render(createElement(CraftNodeTree, { nodes, resolver }));
    });
    expect(host.innerHTML).toContain("swapped");
    expect(host.innerHTML).not.toContain("real");
    await act(async () => root.unmount());
    host.remove();
  });
});
