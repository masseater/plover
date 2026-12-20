import { defineConfig } from "vite-plus";

export default defineConfig({
  msch: { oracles: true },
  run: {
    tasks: {
      "worker-logs": { command: "node bin/worker-logs.ts", cache: false },
    },
  },
});
