import path from "path";
import { defineConfig } from "vite";
import dts from "vite-plugin-dts";

const packageName = "craft-core";

export default defineConfig({
  plugins: [
    dts({
      insertTypesEntry: true,
      include: ["src/**/*.ts"],
      outDir: "dist/types",
    }),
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
      external: ["jsonpath-plus", "uuid"],
      output: {
        preserveModules: true,
        preserveModulesRoot: "src",
        entryFileNames: (chunk) =>
          chunk.name === "index" ? `${packageName}.es.js` : "[name].js",
      },
    },
    emptyOutDir: true,
    reportCompressedSize: false,
  },
});
