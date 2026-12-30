#!/usr/bin/env node
// Writes the release version into every workspace package and into the root
// package's dependency on it, so both packages publish in lockstep and the
// published dependency range always exists on the registry.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const version = process.argv[2];
if (!version) {
  console.error("Usage: sync-package-versions.mjs <version>");
  process.exit(1);
}

const rootDir = join(dirname(fileURLToPath(import.meta.url)), "..");

const rootPkgPath = join(rootDir, "package.json");
const rootPkg = JSON.parse(readFileSync(rootPkgPath, "utf-8"));
rootPkg.dependencies["@versa-stack/craft-core"] = `^${version}`;
writeFileSync(rootPkgPath, JSON.stringify(rootPkg, null, 2) + "\n");

const packages = ["craft-core", "craft-react"];

for (const pkg of packages) {
  const pkgJsonPath = join(rootDir, "packages", pkg, "package.json");
  const pkgJson = JSON.parse(readFileSync(pkgJsonPath, "utf-8"));
  pkgJson.version = version;
  if (pkgJson.dependencies?.["@versa-stack/craft-core"]) {
    pkgJson.dependencies["@versa-stack/craft-core"] = `^${version}`;
  }
  writeFileSync(pkgJsonPath, JSON.stringify(pkgJson, null, 2) + "\n");
  console.log(`packages/${pkg} -> ${version}`);
}
