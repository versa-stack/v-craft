#!/usr/bin/env node
// Writes the release version into every non-private package: the root package
// plus each packages/* workspace that publishes. Private packages keep their
// version; they ship inside the published package, never on their own.
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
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
rootPkg.version = version;
writeFileSync(rootPkgPath, JSON.stringify(rootPkg, null, 2) + "\n");
console.log(`. -> ${version}`);

for (const name of readdirSync(join(rootDir, "packages"))) {
  const pkgJsonPath = join(rootDir, "packages", name, "package.json");
  if (!existsSync(pkgJsonPath)) continue;
  const pkgJson = JSON.parse(readFileSync(pkgJsonPath, "utf-8"));
  if (pkgJson.private) continue;
  pkgJson.version = version;
  writeFileSync(pkgJsonPath, JSON.stringify(pkgJson, null, 2) + "\n");
  console.log(`packages/${name} -> ${version}`);
}
