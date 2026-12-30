// @vitest-environment node
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "fs";
import path from "path";
import { build } from "vite";
import { afterAll, expect, it } from "vitest";

// A site that only renders pages must not ship the editor (#84): bundle what
// a viewer imports from the built package and look for editor-only code.
const root = path.resolve(__dirname, "..");
const cache = path.join(root, "node_modules/.cache");
mkdirSync(cache, { recursive: true });
const out = mkdtempSync(path.join(cache, "v-craft-viewer-"));
afterAll(() => rmSync(out, { recursive: true, force: true }));

it("viewer imports leave out FormKit and the editor panels", async () => {
  await build({ root, logLevel: "silent", build: { outDir: path.join(out, "dist") } });
  writeFileSync(path.join(out, "package.json"), JSON.stringify(
    { name: "@versa-stack/v-craft", type: "module", sideEffects: ["*.css", "*.scss"], module: "./dist/v-craft.es.js" }));
  const entry = path.join(out, "entry.js");
  writeFileSync(entry, `import { CraftCanvas, CraftComponentSimpleText, CraftNodeResolver, CraftNodeViewer, CraftRichTextViewer, CraftStaticRenderer, defaultResolvers, renderRichText, useEditor } from "./dist/v-craft.es.js";
console.log(CraftCanvas, CraftComponentSimpleText, CraftNodeResolver, CraftNodeViewer, CraftRichTextViewer, CraftStaticRenderer, defaultResolvers, renderRichText, useEditor);`);
  const result: any = await build({
    configFile: false, logLevel: "silent",
    resolve: { alias: { "@versa-stack/craft-core": path.join(root, "packages/craft-core/src/index.ts") } },
    build: { write: false, minify: false, sourcemap: true, lib: { entry, formats: ["es"], fileName: "viewer" },
      rollupOptions: { external: [/^vue/, /^pinia/, /^lodash-es/, /^uuid/, /^jsonpath-plus/, /^@formkit/] } },
  });
  const code: string = result[0].output[0].code;
  expect(code).toContain("CraftNodeViewer");
  expect(code).toContain("CraftRichTextViewer");
  expect(code + result[0].output[0].map.sources.join("\n")).not.toMatch(/@tiptap|prosemirror/i);
  expect(code).not.toContain("@formkit");
  expect(code).not.toContain("CraftEditorPanel");
}, 120_000);
