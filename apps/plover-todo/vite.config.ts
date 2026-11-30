import { plover } from "@masseater.dev/plover/vite";
import { otlp } from "@r_masseater/masseater-utils/vitest-otlp";
import { defineConfig } from "vite-plus";
import type { PluginOption } from "vite-plus";

const appPlugins = (mode: string): PluginOption[] => {
  if (mode === "test") {
    return [otlp()];
  }
  return [plover()];
};

export default defineConfig(({ mode }) => ({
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
  plugins: appPlugins(mode),
  test: { include: ["src/**/*.test.ts"], testTimeout: 120_000 },
}));
