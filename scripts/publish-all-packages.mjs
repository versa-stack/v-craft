#!/usr/bin/env node
// Publishes craft-core first, then v-craft, in one process, so the dependency
// the v-craft manifest declares already exists on the registry.
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const tag = process.argv[2] || "latest";

const rootDir = join(dirname(fileURLToPath(import.meta.url)), "..");

execFileSync(
  "npm",
  ["publish", "--workspace", "@versa-stack/craft-core", "--provenance", "--access", "public", "--tag", tag],
  { cwd: rootDir, stdio: "inherit" },
);

execFileSync(
  "npm",
  ["publish", "--provenance", "--access", "public", "--tag", tag],
  { cwd: rootDir, stdio: "inherit" },
);
