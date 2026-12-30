import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const rootDir = join(dirname(fileURLToPath(import.meta.url)), "..");

const declarationFiles = (dir: string): string[] =>
  readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(".d.ts"))
    .map((entry) => join(entry.parentPath, entry.name));

// A published .d.ts may only import bare specifiers the manifest resolves;
// the build alias rewrites @versa-stack/craft-core to a source path the
// tarball does not ship, leaving every re-exported type unresolvable.
describe("the published v-craft package", () => {
  it(
    "emits types that resolve craft-core through the package, not a source path",
    {
      timeout: 120_000,
    },
    () => {
      execFileSync("npm", ["run", "build"], { cwd: rootDir });
      const offending = declarationFiles(join(rootDir, "dist")).filter((file) =>
        /from\s+["'][^"']*packages\//.test(readFileSync(file, "utf-8")),
      );
      expect(offending).toEqual([]);
    },
  );
});
