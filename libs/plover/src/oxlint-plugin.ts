import { lintRulesIn, workspacesUnder } from "#/check-source/index.ts";
import { run } from "#/run-build/index.ts";

/** @hime5 plover.oxlint-plugin.workspaces */
const workspaces = await run(workspacesUnder(process.cwd()));

/** @hime5 plover.oxlint-plugin.plugin */
const PLUGIN = { meta: { name: "plover" }, rules: lintRulesIn(workspaces) };

/** @internal */
export default PLUGIN;
