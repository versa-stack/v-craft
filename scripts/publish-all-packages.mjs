#!/usr/bin/env node
// Publishes every non-private package: the root package plus each packages/*
// workspace. Private packages — the framework-free cores that ship inside the
// published package — never reach the registry, so no new package name ever
// needs a manual first publish.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const tag = process.argv[2] || "latest";

const rootDir = join(dirname(fileURLToPath(import.meta.url)), "..");

const manifest = (dir) => JSON.parse(readFileSync(join(dir, "package.json"), "utf-8"));

const publish = (dir) =>
  execFileSync(
    "npm",
    ["publish", "--provenance", "--access", "public", "--tag", tag],
    { cwd: dir, stdio: "inherit" },
  );

const publishable = (dir) => existsSync(join(dir, "package.json")) && !manifest(dir).private;

publish(rootDir);
for (const name of readdirSync(join(rootDir, "packages"))) {
  const dir = join(rootDir, "packages", name);
  if (publishable(dir)) publish(dir);
}
