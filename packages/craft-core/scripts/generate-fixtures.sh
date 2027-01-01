#!/bin/sh
# Usage: scripts/generate-fixtures.sh <v-craft checkout, with `npm ci` done>
set -eu
here=$(cd "$(dirname "$0")/.." && pwd)
cd "$1"
tmp=tests/parity-fixtures-tmp
mkdir "$tmp"
trap 'rm -rf "$tmp"' EXIT
cp "$here/scripts/generate-fixtures.ts" "$tmp/generate.spec.ts"
cp "$here/fixtures/normalize.js" "$tmp/normalize.js"
FIXTURES_DIR="$here/fixtures" npx vitest run "$tmp/generate.spec.ts"
