import { repositoryConfig } from "@r_masseater/msch/config";
import { defineConfig } from "vite-plus";

/** @hime5 plover-repository.vite-config.built */
const built = await repositoryConfig({
  root: import.meta.dirname,
  usage: { endpoint: "https://telemetry.masseater.dev" },
  fallow: {
    production: true,
    framework: [
      {
        name: "plover",
        enablers: ["@r_masseater/plover"],
        entryPointRole: "runtime",
        entryPoints: ["src/**/*.server.ts"],
        alwaysUsed: ["src/generated/plover.ts", "src/styles.css"],
      },
    ],
    typeAware: {
      apiEntryPoints: ["vite.config.ts"],
    },
  },
  comments: {
    allow: [
      { files: ["{apps,libs}/*/migrations/**/*.sql"], text: "> statement-breakpoint" },
      { files: ["**/*.test.ts"], text: "@vitest-environment happy-dom" },
    ],
  },
  run: {
    remoteCache: "https://task-cache.masseater.dev/projects/plover",
  },
});

export default defineConfig({
  ...built,
  skills: {
    "Effect-TS/skills": {
      commit: "155c50c911f9c99c294ef8a4461981c5bbe6453e",
      root: "skills",
      skills: ["effect-ts"],
    },
  },
});
