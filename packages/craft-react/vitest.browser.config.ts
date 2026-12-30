import path from "path";
import { playwright } from "@vitest/browser-playwright";
import { defineConfig } from "vitest/config";

export default defineConfig({
  root: __dirname,
  resolve: {
    alias: {
      "@versa-stack/craft-core": path.resolve(
        __dirname,
        "../craft-core/src/index.ts",
      ),
      "@versa-stack/craft-react": path.resolve(__dirname, "src/index.ts"),
    },
  },
  test: {
    include: ["tests/browser/**/*.spec.tsx"],
    testTimeout: 30000,
    browser: {
      enabled: true,
      headless: true,
      screenshotFailures: false,
      provider: playwright(),
      instances: [{ browser: "chromium" }],
    },
  },
});
