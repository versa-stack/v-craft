import path from "path";
import { configDefaults, defineConfig } from "vitest/config";
import vue from "@vitejs/plugin-vue";

export default defineConfig({
  plugins: [vue()],
  resolve: {
    alias: {
      "@versa-stack/craft-core": path.resolve(
        __dirname,
        "packages/craft-core/src/index.ts",
      ),
      "@versa-stack/v-craft": path.resolve(__dirname, "src/index.ts"),
    },
  },
  test: {
    environment: "happy-dom",
    exclude: [...configDefaults.exclude, "**/tests/browser/**"],
    coverage: {
      exclude: [
        "docs/**",
        "tests/**",
        "scripts/**",
        "src/index.ts",
        "*.config.{js,ts}",
        "**/node_modules/**",
        "**/dist/**",
      ],
    },
  },
});
