import path from "path";
import { defineConfig } from "vite";
import dts from "vite-plugin-dts";

const packageName = "craft-react";

export default defineConfig({
  plugins: [
    dts({
      tsconfigPath: "tsconfig.build.json",
      include: ["src/**/*.ts", "src/**/*.tsx"],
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
        "@versa-stack/craft-core",
        "react",
        "react-dom",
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
    emptyOutDir: true,
    reportCompressedSize: false,
  },
});
