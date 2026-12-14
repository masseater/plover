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
      "届いた失敗のログを worker-logs と同じ集計にかけ、元のソースの行に戻ると確かめる": {
        dependencies: ["cloudflare-logs"],
      },
      "本番の med-db と mosaic で plover の確認用の操作を開き、失敗を起こす": {
        dependencies: ["@r_masseater/node-repo"],
      },
      "デプロイのビルドと、ソースマップのためのビルドし直しが同じ assets を出すと確かめる": {
        dependencies: ["@alchemy.run/cloudflare", "alchemy"],
      },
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
  plugins: [plover(), otlp(), lapse()],
  test: {
    include: ["src/**/*.test.ts"],
    setupFiles: ["./src/vitest.setup.ts"],
    testTimeout: 120_000,
    fileParallelism: false,
    sequence: { groupOrder: 1 },
  },
});
