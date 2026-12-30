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

async function bundle(name: string, imports: string) {
  const entry = path.join(out, `${name}.js`);
  writeFileSync(
    entry,
    `import { ${imports} } from "./dist/v-craft.es.js";
console.log(${imports});`,
  );
  const result = await build({
    configFile: false,
    logLevel: "silent",
    resolve: {
      alias: {
        "@versa-stack/craft-core": path.join(
          root,
          "packages/craft-core/src/index.ts",
        ),
      },
    },
    build: {
      write: false,
      minify: false,
      sourcemap: true,
      lib: { entry, formats: ["es"], fileName: name },
      rollupOptions: {
        external: [
          /^vue/,
          /^lodash-es/,
          /^uuid/,
          /^jsonpath-plus/,
          /^@formkit/,
          /^@tiptap\//,
          /^prosemirror-/,
        ],
      },
    },
  });
  if (!Array.isArray(result)) throw new Error("Expected Vite library output");
  return result.flatMap((format) =>
    format.output.filter((file) => file.type === "chunk"),
  );
}

const editorPackages = /@tiptap|prosemirror/i;

it("viewer imports leave out FormKit, editor panels, and all rich text editor chunks", async () => {
  await build({
    root,
    logLevel: "silent",
    build: { outDir: path.join(out, "dist") },
  });
  writeFileSync(
    path.join(out, "package.json"),
    JSON.stringify({
      name: "@versa-stack/v-craft",
      type: "module",
      sideEffects: ["*.css", "*.scss"],
      module: "./dist/v-craft.es.js",
    }),
  );
  const viewer = await bundle(
    "viewer",
    "CraftCanvas, CraftComponentRichText, CraftComponentSimpleText, CraftNodeResolver, CraftNodeViewer, CraftRichTextViewer, CraftStaticRenderer, defaultResolvers, renderRichText, useEditor",
  );
  const code = viewer.map((chunk) => chunk.code).join("\n");
  expect(code).toContain("CraftNodeViewer");
  expect(code).toContain("CraftRichTextViewer");
  expect(code).toContain("CraftComponentRichText");
  expect(
    code + viewer.flatMap((chunk) => chunk.map?.sources ?? []).join("\n"),
  ).not.toMatch(editorPackages);
  expect(code).not.toContain("CraftRichTextEditor");
  expect(code).not.toContain("@formkit");
  expect(code).not.toContain("CraftEditorPanel");

  const editor = await bundle(
    "editor",
    "CraftComponentRichText, CraftNodeEditor, CraftRichTextEditor",
  );
  expect(editor.find((chunk) => chunk.isEntry)?.code).not.toMatch(
    editorPackages,
  );
  const tiptapChunks = editor.filter((chunk) =>
    editorPackages.test(chunk.code),
  );
  expect(tiptapChunks).toHaveLength(1);
  expect(tiptapChunks[0].isDynamicEntry).toBe(true);
  expect(editor.flatMap((chunk) => chunk.dynamicImports)).toContain(
    tiptapChunks[0].fileName,
  );
}, 120_000);
