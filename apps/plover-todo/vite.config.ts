import { plover } from "@masseater.dev/plover/vite";
import { otlp } from "@r_masseater/masseater-utils/vitest-otlp";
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
  plugins: [plover(), otlp()],
  test: { include: ["src/**/*.test.ts"], testTimeout: 120_000, fileParallelism: false },
});
