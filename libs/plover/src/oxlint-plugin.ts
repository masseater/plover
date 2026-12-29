import { lintRules, lintSeverities } from "#/check-source/index.ts";

/** @hime5 plover.oxlint-plugin.plugin */
const PLUGIN = { meta: { name: "plover" }, rules: lintRules };

/** @internal */
export default PLUGIN;

/** @hime5 plover.oxlint-plugin.lint-config */
const LINT_CONFIG = { jsPlugins: [import.meta.filename], rules: lintSeverities };

/** @stability experimental */
export const lintConfig = (): typeof LINT_CONFIG => LINT_CONFIG;
