// @vitest-environment node
import { execFileSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import ts from "typescript";
import { afterAll, expect, it } from "vitest";

// What a consumer reads: the published packages built, packed and unpacked
// into node_modules. The build runs in a copy, so it shares no dist/ with other
// specs. The copy stands outside node_modules (declaration paths are written as
// in the repository) and in a dot directory, which no test glob enters.
const root = path.resolve(__dirname, "..");
const tmp = mkdtempSync(path.join(root, ".types-check-"));
afterAll(() => rmSync(tmp, { recursive: true, force: true }));

const repo = path.join(tmp, "repo");
const installed = path.join(tmp, "consumer/node_modules/@versa-stack");

const build = (dir: string) =>
  execFileSync(path.join(root, "node_modules/.bin/vite"), ["build"], {
    cwd: dir,
    stdio: "pipe",
  });

const install = (dir: string, name: string) => {
  const manifest = path.join(dir, "package.json");
  const pkg = JSON.parse(readFileSync(manifest, "utf-8"));
  writeFileSync(manifest, JSON.stringify({ ...pkg, version: "0.0.0" }));
  const tarball = execFileSync("npm", ["pack", "--silent"], { cwd: dir })
    .toString()
    .trim();
  const target = path.join(installed, name);
  mkdirSync(target, { recursive: true });
  execFileSync("tar", [
    "-xzf",
    path.join(dir, tarball),
    "-C",
    target,
    "--strip-components=1",
  ]);
};

const declarations = (dir: string) =>
  (readdirSync(dir, { recursive: true }) as string[])
    .filter((f) => f.endsWith(".d.ts"))
    .map((f) => path.join(dir, f));

// Every module specifier a declaration file carries: import/export from and
// import("...") type references.
const specifiers = (file: string) =>
  [
    ...readFileSync(file, "utf-8").matchAll(
      /(?:from|import)\s*\(?['"]([^'"]+)['"]/g,
    ),
  ].map((m) => m[1]);

const resolvesInside = (file: string, specifier: string) => {
  const base = path.resolve(path.dirname(file), specifier);
  return (
    existsSync(`${base}.d.ts`) ||
    existsSync(`${base}.ts`) ||
    existsSync(path.join(base, "index.d.ts"))
  );
};

it(
  "packed declarations of the published packages resolve to real types",
  { timeout: 300_000 },
  () => {
    for (const entry of [
      "src",
      "packages",
      "package.json",
      "vite.config.ts",
      "tsconfig.json",
    ]) {
      cpSync(path.join(root, entry), path.join(repo, entry), {
        recursive: true,
        filter: (f) => !/[\\/](dist|node_modules)$/.test(f),
      });
    }
    const react = path.join(repo, "packages/craft-react");
    build(react);
    build(repo);
    install(react, "craft-react");
    install(repo, "v-craft");

    // Each package ships alone: no manifest may depend on another @versa-stack
    // package, no type may name one, and every relative specifier must land on
    // a file inside the same tarball.
    for (const name of ["craft-react", "v-craft"]) {
      const dir = path.join(installed, name);
      const manifest = JSON.parse(
        readFileSync(path.join(dir, "package.json"), "utf-8"),
      );
      expect(
        JSON.stringify({
          ...manifest.dependencies,
          ...manifest.peerDependencies,
        }),
      ).not.toContain("@versa-stack");

      for (const file of declarations(dir)) {
        const specifiers_ = specifiers(file);
        expect(
          specifiers_.filter((s) => s.includes("@versa-stack")),
          file,
        ).toEqual([]);
        expect(
          specifiers_.filter(
            (s) => s.startsWith(".") && !resolvesInside(file, s),
          ),
          file,
        ).toEqual([]);
      }
    }

    const consumer = path.join(tmp, "consumer/index.ts");
    writeFileSync(
      consumer,
      `import * as react from "@versa-stack/craft-react";
import * as vcraft from "@versa-stack/v-craft";
export { react, vcraft };
`,
    );
    const program = ts.createProgram([consumer], {
      module: ts.ModuleKind.ESNext,
      moduleResolution: ts.ModuleResolutionKind.Bundler,
      target: ts.ScriptTarget.ESNext,
      strict: true,
      noEmit: true,
    });
    const unresolved = ts
      .getPreEmitDiagnostics(program)
      .filter(
        (d) => d.code === 2307 && d.file?.fileName.includes("@versa-stack"),
      )
      .map(
        (d) =>
          `${d.file?.fileName}: ${ts.flattenDiagnosticMessageText(d.messageText, "\n")}`,
      );
    expect(unresolved).toEqual([]);

    const checker = program.getTypeChecker();
    const imports = program
      .getSourceFile(consumer)!
      .statements.filter(ts.isImportDeclaration);
    const minExports: Record<string, number> = {
      "@versa-stack/craft-react": 6,
      "@versa-stack/v-craft": 10,
    };
    for (const statement of imports) {
      const module = checker.getSymbolAtLocation(statement.moduleSpecifier)!;
      const exported = checker.getExportsOfModule(module);
      const spec = statement.moduleSpecifier.getText().replace(/['"]/g, "");
      expect(exported.length, spec).toBeGreaterThanOrEqual(
        minExports[spec] ?? 10,
      );
      const anyTyped = exported.filter((symbol) => {
        const target =
          symbol.flags & ts.SymbolFlags.Alias
            ? checker.getAliasedSymbol(symbol)
            : symbol;
        const type =
          target.flags & ts.SymbolFlags.Value
            ? checker.getTypeOfSymbol(target)
            : checker.getDeclaredTypeOfSymbol(target);
        return type.flags & ts.TypeFlags.Any;
      });
      expect(
        anyTyped.map((s) => s.name),
        statement.moduleSpecifier.getText(),
      ).toEqual([]);
    }
  },
);
