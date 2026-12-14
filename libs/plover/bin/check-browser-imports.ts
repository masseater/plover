import { enableCompileCache } from "node:module";

enableCompileCache();

const { fileURLToPath } = await import("node:url");
const { runBrowserImportsCheck } = await import("#/split-build/index.ts");

await runBrowserImportsCheck(fileURLToPath(new URL("../../..", import.meta.url)));
