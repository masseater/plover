import { Array as Arr } from "effect";
import type { Plugin } from "vite-plus";

import { tracingReporter } from "#/lapse-reporter.ts";

export { withOtelEnv } from "#/lapse-config.ts";

/** @hime5 workers-otel.lapse.reporter */
const reporter = tracingReporter();

export const lapse = (): Plugin => ({
  name: "lapse",
  configureVitest: ({ vitest }): void => {
    const { reporters } = vitest.config;
    if (!Arr.contains(reporters, reporter)) {
      reporters.push(reporter);
    }
  },
});
