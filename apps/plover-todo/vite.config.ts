import { plover } from "@masseater.dev/plover/vite";
import { lapse } from "@r_masseater/workers-otel/lapse";
import { otlp } from "@r_masseater/workers-otel/vitest-otlp";
import { defineConfig } from "vite-plus";

export default defineConfig({
  msch: {
    devDependencies: {
      "ビルドした Worker を Miniflare で動かしてテストする": {
        dependencies: ["miniflare"],
      },
      "ハイドレーションと RPC を実ブラウザで確かめる": {
        dependencies: ["playwright-core"],
      },
    },
  },
  plugins: [plover(), otlp(), lapse()],
  test: {
    include: ["src/**/*.test.ts"],
    setupFiles: ["./src/vitest.setup.ts"],
    testTimeout: 120_000,
    fileParallelism: false,
    sequence: { groupOrder: 1 },
  },
});
