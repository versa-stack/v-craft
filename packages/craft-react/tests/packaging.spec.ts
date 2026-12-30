import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const pkgDir = join(dirname(fileURLToPath(import.meta.url)), "..");

const entryPoints = (pkg: Record<string, unknown>): string[] => {
  const paths: string[] = [];
  const walk = (value: unknown) => {
    if (typeof value === "string") paths.push(value);
    else if (value && typeof value === "object")
      Object.values(value).forEach(walk);
  };
  walk(pkg.exports);
  for (const key of ["main", "module", "types"]) {
    if (typeof pkg[key] === "string") paths.push(pkg[key] as string);
  }
  return paths;
};

describe("the published craft-react package", () => {
  it("ships every file its manifest points at", { timeout: 120_000 }, () => {
    execFileSync("npm", ["run", "build"], { cwd: pkgDir });
    const [pack] = JSON.parse(
      execFileSync("npm", ["pack", "--dry-run", "--json"], {
        cwd: pkgDir,
      }).toString(),
    );
    const shipped = new Set(
      (pack.files as { path: string }[]).map((f) => f.path),
    );
    const pkg = JSON.parse(readFileSync(join(pkgDir, "package.json"), "utf-8"));
    for (const entry of entryPoints(pkg)) {
      expect(
        shipped.has(entry.replace(/^\.\//, "")),
        `${entry} is not in the package`,
      ).toBe(true);
    }
  });
});
