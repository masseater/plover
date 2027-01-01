import { defineConfig } from "vite-plus";

export default defineConfig({
  run: {
    tasks: {
      "probe-production": {
        command: [
          "vp exec playwright-core install --with-deps webkit",
          "node bin/probe-production.ts",
        ],
        cache: false,
      },
    },
  },
});
