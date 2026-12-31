import path from "path";
import { defineConfig } from "vite";
import dts from "vite-plugin-dts";

const packageName = "craft-react";

export default defineConfig({
  resolve: {
    alias: {
      "@versa-stack/craft-core": path.resolve(
        __dirname,
        "../craft-core/src/index",
      ),
    },
  },
  plugins: [
    dts({
      tsconfigPath: "tsconfig.build.json",
      insertTypesEntry: true,
      include: ["src/**/*.ts", "src/**/*.tsx", "../craft-core/src/**/*.ts"],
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
      external: [
        "react",
        "react-dom",
        "uuid",
        "jsonpath-plus",
        /^react(\/.+)?$/,
        /^react-dom(\/.+)?$/,
      ],
      output: {
        preserveModules: true,
        preserveModulesRoot: "src",
        entryFileNames: (chunk) =>
          chunk.name === "index" ? `${packageName}.es.js` : "[name].js",
      },
    },
    commonjsOptions: {
      include: [/node_modules/, /jsonpath/],
      transformMixedEsModules: true,
    },
    emptyOutDir: true,
    reportCompressedSize: false,
  },
});
