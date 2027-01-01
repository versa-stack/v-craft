// @vitest-environment node
import { execFileSync } from "node:child_process";
import { expect, it } from "vitest";

// The git tree of the source commit fb6879bb54c24810ad365294ca9d79e43c8e43b3.
// Core changes start in the source repository; copy the new commit here and update both.
const SOURCE_TREE = "edb09b4052db14714e91c3e144acc52c23da278a";

const git = (...args: string[]) => execFileSync("git", args, { encoding: "utf-8" }).trim();

it("packages/craft-core matches its source", () => {
  expect(git("status", "--porcelain", "--", "packages/craft-core")).toBe("");
  expect(git("rev-parse", "HEAD:packages/craft-core")).toBe(SOURCE_TREE);
});
