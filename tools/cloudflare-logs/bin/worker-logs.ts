import { enableCompileCache } from "node:module";

enableCompileCache();

const { runWorkerLogs } = await import("#/worker-logs-command.ts");

runWorkerLogs();
