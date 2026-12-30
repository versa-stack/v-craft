import { describe, expect, it, vi } from "vitest";
import { renderToString } from "react-dom/server";
import { hydrateRoot } from "react-dom/client";
import { createElement, type ComponentType, type ReactNode } from "react";
import type { CraftNode } from "@versa-stack/craft-core";
import { CraftNodeTree } from "../src/index";

const Button: ComponentType<{ onClick?: () => void; children?: ReactNode }> = (
  props,
) => createElement("button", { onClick: props.onClick }, props.children);
const Text: ComponentType<{ content?: string }> = (props) =>
  createElement("p", null, props.content);

const resolverMap = {
  a: { componentName: "Btn", component: Button },
  b: { componentName: "Txt", component: Text },
};

const nodes: CraftNode[] = [
  {
    uuid: "n1",
    componentName: "Txt",
    props: { content: "hydrated" },
    slots: {},
  },
];

describe("hydration", () => {
  it("hydrates the server markup without a mismatch", async () => {
    const errors: string[] = [];
    const spy = vi.spyOn(console, "error").mockImplementation((...args) => {
      errors.push(args.map(String).join(" "));
    });
    const host = document.createElement("div");
    host.innerHTML = renderToString(
      createElement(CraftNodeTree, { nodes, resolverMap }),
    );
    document.body.appendChild(host);
    hydrateRoot(host, createElement(CraftNodeTree, { nodes, resolverMap }));
    await new Promise((r) => setTimeout(r, 50));
    spy.mockRestore();
    const mismatch = errors.filter((e) =>
      /hydration|did not match|Hydration/i.test(e),
    );
    expect(mismatch).toEqual([]);
    expect(host.querySelector("p")?.textContent).toBe("hydrated");
  });
});
