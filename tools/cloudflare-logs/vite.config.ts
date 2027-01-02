import { defineConfig } from "vite-plus";

export default defineConfig({
  presets: { oracles: true },
  run: {
    tasks: {
      "trace-timeline": { command: "node bin/trace-timeline.ts", cache: false },
      "worker-logs": { command: "node bin/worker-logs.ts", cache: false },
    },
  },
});
