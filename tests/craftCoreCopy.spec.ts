// @vitest-environment node
import { execFileSync } from "node:child_process";
import { expect, it } from "vitest";

// The git tree of the source commit 5ec7d17acb00c95bd576138519118e822d11c00a.
// Core changes start in the source repository; copy the new commit here and update both.
const SOURCE_TREE = "6e168760d5508ae23d8616fe0e65b5e7b4457234";

const git = (...args: string[]) => execFileSync("git", args, { encoding: "utf-8" }).trim();

it("packages/craft-core matches its source", () => {
  expect(git("status", "--porcelain", "--", "packages/craft-core")).toBe("");
  expect(git("rev-parse", "HEAD:packages/craft-core")).toBe(SOURCE_TREE);
});
