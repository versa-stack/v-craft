/// <reference types="vitest" />
import path from "path";
import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";
import dts from "vite-plugin-dts";
import tailwindcss from "@tailwindcss/vite";

const packageName = "v-craft";

export default defineConfig({
  resolve: {
    alias: {
      "@versa-stack/craft-core": path.resolve(
        __dirname,
        "packages/craft-core/src/index.ts",
      ),
    },
  },
  plugins: [
    vue(),
    dts({
      insertTypesEntry: true,
      // Without it the source alias ends up in the published declarations.
      aliasesExclude: [/^@versa-stack\/craft-core/],
      include: ["src/**/*.ts", "src/**/*.vue"],
      outDir: "dist/types",
      // Consumers resolve @versa-stack/craft-core through its published
      // manifest; rewriting it to the aliased source path ships broken types.
      aliasesExclude: ["@versa-stack/craft-core"],
    }),
    tailwindcss(),
  ],
  build: {
    sourcemap: true,
    minify: "esbuild",
    target: "esnext",
    lib: {
      entry: path.resolve(__dirname, "src/index.ts"),
      fileName: (format) => `${packageName}.${format}.js`,
      formats: ["es"],
      name: packageName,
    },
    rollupOptions: {
      external: [
        "vue",
        "@formkit/vue",
        "@versa-stack/craft-core",
        "lodash-es",
        "uuid",
        "jsonpath-plus",
      ],
      output: {
        // One file per source module, so a consumer that only renders pages
        // drops the editor panels and the FormKit they import (#84).
        preserveModules: true,
        preserveModulesRoot: "src",
        entryFileNames: (chunk) =>
          chunk.name === "index" ? `${packageName}.es.js` : "[name].js",
        globals: {
          vue: "Vue",
          "@formkit/vue": "FormKitVue",
          "lodash-es": "_",
          uuid: "uuid",
          jsonpath: "jsonpath",
        },
        interop: "auto",
      },
    },
    commonjsOptions: {
      include: [/node_modules/, /jsonpath/],
      transformMixedEsModules: true,
    },
    emptyOutDir: true,
    reportCompressedSize: false,
  },
  test: {
    environment: "happy-dom",
    globals: true,
    coverage: {
      reporter: ["text", "json", "html"],
      exclude: ["node_modules/", "src/**/*.{test,spec}.{js,ts}"],
    },
  },
  optimizeDeps: {
    include: ["jsonpath", "lodash-es"],
  },
});
