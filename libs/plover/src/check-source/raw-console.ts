import { Array as Arr } from "effect";
import { Visitor } from "vite/rolldown/utils";
import type { ESTree } from "vite/rolldown/utils";

import type { Finding, Gate } from "./source-gate.ts";

/** @hime5 plover.raw-console.console */
const CONSOLE = "console";

const consoleUse = (node: ESTree.MemberExpression): readonly Finding[] =>
  Arr.filter(
    [
      {
        invariantId: "plover/raw-console",
        at: node.start,
        problem:
          "console writes text that no trace, log search or redaction of plover sees, and it stays in the shipped code.",
        fix: "Log with Effect.logInfo, Effect.logWarning or Effect.logError and give the values as annotations with Effect.annotateLogs.",
      },
    ],
    () => node.object.type === "Identifier" && node.object.name === CONSOLE,
  );

/** @internal */
export const consoleFindings = (program: ESTree.Program): readonly Finding[] => {
  const found: Finding[] = [];
  new Visitor({
    MemberExpression: (node): void => {
      found.push(...consoleUse(node));
    },
  }).visit(program);
  return found;
};

/**
 * @hime5 plover.raw-console.raw-console-gate
 * @internal
 */
export const rawConsoleGate: Gate = {
  name: "plover:raw-console",
  contract: "App code logs through Effect's logger, which plover traces and redacts.",
  reach: "app",
  servers: true,
  findings: consoleFindings,
};
