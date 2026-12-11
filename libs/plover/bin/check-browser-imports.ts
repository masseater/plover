import { fileURLToPath } from "node:url";

import { runBrowserImportsCheck } from "#/split-build/index.ts";

await runBrowserImportsCheck(fileURLToPath(new URL("../../..", import.meta.url)));
