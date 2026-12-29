import { defineConfig } from "vite-plus";

export default defineConfig({
  msch: {
    dependencies: {
      "Opens the deployed apps in real browsers": { dependencies: ["playwright-core"] },
    },
  },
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
