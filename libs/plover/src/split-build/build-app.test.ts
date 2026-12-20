import { expect, test } from "vite-plus/test";

import { WORKER, appConfig } from "./build-app.ts";

test("the Worker bundle runs its modules in import order, so a CommonJS polyfill such as reflect-metadata is in place before the package that checks for it", () => {
  expect(appConfig({})).toMatchObject({
    environments: {
      [WORKER]: { build: { rolldownOptions: { output: { strictExecutionOrder: true } } } },
    },
  });
});
