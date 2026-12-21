import { lintRules, lintSeverities } from "#/split-build/index.ts";

/** @hime5 plover.oxlint-plugin.plugin */
const PLUGIN = { meta: { name: "plover" }, rules: lintRules };

/** @internal */
export default PLUGIN;

/**
 * @hime5 plover.oxlint-plugin.lint-config
 * @stability experimental
 */
export const lintConfig = { jsPlugins: [import.meta.filename], rules: lintSeverities };
