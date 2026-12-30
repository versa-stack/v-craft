import path from "path";
import vue from "@vitejs/plugin-vue";
import { playwright } from "@vitest/browser-playwright";
import { defineConfig } from "vitest/config";
import type { BrowserCommand } from "vitest/node";

/** Opens the rich text and types at once, with real key events and a fixed pause between keys. */
const openAndType: BrowserCommand<[inIframe: boolean, how: string, text: string, delay: number]> = async (
  context,
  inIframe,
  how,
  text,
  delay,
) => {
  const frame = inIframe ? context.iframe.frameLocator("iframe") : context.iframe;
  const block = frame.locator('[role="button"][aria-label="Edit rich text"]');
  if (how === "double click") {
    await block.dblclick();
  } else {
    await block.focus();
    await context.page.keyboard.press("Enter");
  }
  await context.page.keyboard.type(text, { delay });
  // A burst can end before the editor has loaded; leaving it needs the editor.
  await frame.locator(".tiptap.ProseMirror-focused").waitFor();
};

/** Replaces a plain text with real key events, on the canvas or in the inspector's content field. */
const retype: BrowserCommand<[inIframe: boolean, where: string, text: string]> = async (
  context,
  inIframe,
  where,
  text,
) => {
  const canvas = inIframe ? context.iframe.frameLocator("iframe") : context.iframe;
  const block = canvas.locator('[data-craft-uuid="plain"]');
  if (where === "canvas") await block.dblclick();
  else await block.click();
  const field =
    where === "canvas" ? block.locator("textarea") : context.iframe.locator('[name="content"]');
  await field.press("Control+a");
  await context.page.keyboard.type(text, { delay: 20 });
  if (where === "canvas") await field.press("Enter");
};

export default defineConfig({
  plugins: [vue()],
  resolve: {
    alias: {
      "@versa-stack/craft-core": path.resolve(__dirname, "packages/craft-core/src/index.ts"),
    },
  },
  test: {
    include: ["tests/browser/**/*.spec.ts"],
    testTimeout: 30000,
    browser: {
      enabled: true,
      headless: true,
      screenshotFailures: false,
      provider: playwright(),
      instances: [{ browser: "chromium" }],
      commands: { openAndType, retype },
    },
  },
});
