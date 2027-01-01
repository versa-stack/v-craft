import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const coreDir = join(dirname(fileURLToPath(import.meta.url)), "..");

// Every path a consumer resolves: the entry fields plus every string leaf in
// the exports map.
const entryPoints = (pkg: Record<string, unknown>): string[] => {
  const paths: string[] = [];
  const walk = (value: unknown) => {
    if (typeof value === "string") paths.push(value);
    else if (value && typeof value === "object") Object.values(value).forEach(walk);
  };
  walk(pkg.exports);
  for (const key of ["main", "module", "types"]) {
    if (typeof pkg[key] === "string") paths.push(pkg[key] as string);
  }
  return paths;
};

describe("the published craft-core package", () => {
  it("ships every file its manifest points at", { timeout: 120_000 }, () => {
    execFileSync("npm", ["run", "build"], { cwd: coreDir });
    const [pack] = JSON.parse(
      execFileSync("npm", ["pack", "--dry-run", "--json"], { cwd: coreDir }).toString(),
    );
    const shipped = new Set((pack.files as { path: string }[]).map((f) => f.path));
    const pkg = JSON.parse(readFileSync(join(coreDir, "package.json"), "utf-8"));
    for (const entry of entryPoints(pkg)) {
      if (entry.includes("*")) continue;
      expect(shipped.has(entry.replace(/^\.\//, "")), `${entry} is not in the package`).toBe(true);
    }
    expect(shipped.has("fixtures/refused-props.json")).toBe(true);
    for (const name of JSON.parse(readFileSync(join(coreDir, "fixtures/index.json"), "utf-8"))) {
      expect(shipped.has(`fixtures/${name}.json`) && shipped.has(`fixtures/${name}.html`), name).toBe(true);
    }
  });
});
