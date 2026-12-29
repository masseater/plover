import { expect, test } from "vite-plus/test";

import { WORKER } from "#/build-files/index.ts";

import { appConfig } from "./app-config.ts";

test("every asset stays a file of its own, because the page's Content Security Policy refuses a font written into the CSS as a data: URL", () => {
  expect(appConfig({})).toMatchObject({ build: { assetsInlineLimit: 0 } });
});

test("the Worker bundle runs its modules in import order, so a CommonJS polyfill such as reflect-metadata is in place before the package that checks for it", () => {
  expect(appConfig({})).toMatchObject({
    environments: {
      [WORKER]: { build: { rolldownOptions: { output: { strictExecutionOrder: true } } } },
    },
  });
});
