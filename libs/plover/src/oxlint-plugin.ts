import { lintRulesIn, lintSeverities, workspacesUnder } from "#/check-source/index.ts";
import { run } from "#/run-build/index.ts";

/** @hime5 plover.oxlint-plugin.workspaces */
const workspaces = await run(workspacesUnder(process.cwd()));

/** @hime5 plover.oxlint-plugin.plugin */
const PLUGIN = { meta: { name: "plover" }, rules: lintRulesIn(workspaces) };

/** @internal */
export default PLUGIN;

/** @hime5 plover.oxlint-plugin.lint-config */
const LINT_CONFIG = { jsPlugins: [import.meta.filename], rules: lintSeverities };

/** @stability experimental */
export const lintConfig = (): typeof LINT_CONFIG => LINT_CONFIG;
