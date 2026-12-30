import { describe, expect, it } from "vitest";
import type { App } from "vue";
import { VCraft } from "../src";

describe("VCraft.install", () => {
  it("registers components on a shim that only forwards component()", () => {
    const registered: Record<string, unknown> = {};
    const shim = {
      component: (name: string, component: unknown) =>
        (registered[name] = component),
    } as unknown as App;
    expect(() => VCraft.install(shim)).not.toThrow();
    expect(Object.keys(registered).length).toBeGreaterThan(0);
  });
});
