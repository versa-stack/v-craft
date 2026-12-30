#!/usr/bin/env node
// Publishes craft-core first, then the packages depending on it, in one
// process, so every dependency a manifest declares exists on the registry.
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const tag = process.argv[2] || "latest";

const rootDir = join(dirname(fileURLToPath(import.meta.url)), "..");

execFileSync(
  "npm",
  [
    "publish",
    "--workspace",
    "@versa-stack/craft-core",
    "--provenance",
    "--access",
    "public",
    "--tag",
    tag,
  ],
  { cwd: rootDir, stdio: "inherit" },
);

execFileSync(
  "npm",
  [
    "publish",
    "--workspace",
    "@versa-stack/craft-react",
    "--provenance",
    "--access",
    "public",
    "--tag",
    tag,
  ],
  { cwd: rootDir, stdio: "inherit" },
);

execFileSync(
  "npm",
  ["publish", "--provenance", "--access", "public", "--tag", tag],
  { cwd: rootDir, stdio: "inherit" },
);
