import { enableCompileCache } from "node:module";

enableCompileCache();

const { runMain } = await import("@r_masseater/node-repo/node-main");
const { probeProduction } = await import("#/probe-production.ts");

runMain("probe-production")(probeProduction);
