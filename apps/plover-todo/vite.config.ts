import { plover } from "@r_masseater/plover/vite";
import { otlp } from "@r_masseater/workers-otel/vitest-otlp";
import { defineConfig } from "vite-plus";

import { SITE_NAME } from "./src/site-name.ts";
import { theme } from "./src/theme.ts";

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
      "デプロイのビルドと、ソースマップのためのビルドし直しが同じ assets を出すと確かめる": {
        dependencies: ["@alchemy.run/cloudflare", "alchemy"],
      },
    },
  },
  plugins: [plover({ name: SITE_NAME, theme, visibility: "owner" }), otlp()],
  test: {
    include: ["src/**/*.test.ts"],
    setupFiles: ["./src/vitest.setup.ts"],
    testTimeout: 120_000,
    fileParallelism: false,
  },
});
