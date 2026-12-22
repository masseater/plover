import { library } from "@r_masseater/msch/library";
import { lockedCache } from "@r_masseater/msch/locked-inputs";
import { defineConfig } from "vite-plus";

export default defineConfig({
  msch: {
    dependencies: {
      "利用者のテストへ実物の D1 と R2 を渡すため、Miniflare は peer として利用者から受ける": {
        dependencies: ["miniflare"],
      },
    },
    devDependencies: {
      "テストの D1 と R2 は Miniflare が動かす本物を使う": {
        dependencies: ["miniflare"],
      },
    },
    publish: { installSize: "20 MB" },
  },
  pack: await library({ directory: import.meta.dirname }),
  run: {
    tasks: {
      test: { command: "vp test run", cache: lockedCache() },
      build: { command: "vp pack", cache: lockedCache() },
    },
  },
});
