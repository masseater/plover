import { Array as Arr, Record as Rec, String as Str, pipe } from "effect";
import type { ESTree } from "vite/rolldown/utils";

import { designGate } from "./design-system-only.ts";
import { lintsIn } from "./lint-workspace.ts";
import type { Workspace } from "./lint-workspace.ts";
import { keptFindings } from "./source-gate.ts";
import type { Gate } from "./source-gate.ts";
import { appGates } from "./source-gates.ts";

/** @hime5 plover.lint-rules.prefix */
const PREFIX = "plover:";

/**
 * @hime5 plover.lint-rules.place
 * @internal
 */
export interface Place {
  readonly line: number;
  readonly column: number;
}

/**
 * @hime5 plover.lint-rules.context
 * @internal
 */
export interface RuleContext {
  readonly filename: string;
  readonly sourceCode: {
    readonly text: string;
    readonly getLocFromIndex: (index: number) => Place;
  };
  readonly report: (report: { readonly message: string; readonly loc: Place }) => void;
}

/**
 * @hime5 plover.lint-rules.visitor
 * @internal
 */
export interface Visitor {
  readonly Program: (program: ESTree.Program) => void;
}

/**
 * @hime5 plover.lint-rules.rule
 * @internal
 */
export interface LintRule {
  readonly meta: { readonly type: "problem"; readonly docs: { readonly description: string } };
  readonly create: (context: RuleContext) => Visitor;
}

const ruleName = (gate: Gate): string => Str.slice(PREFIX.length)(gate.name);

const reportAll = (gate: Gate, context: RuleContext, program: ESTree.Program): void => {
  const findings = gate.findings(program, context.sourceCode.text);
  for (const { invariantId, at, problem, fix } of keptFindings(gate, context.filename, findings)) {
    context.report({
      message: `[${invariantId}] ${problem} ${fix}`,
      loc: context.sourceCode.getLocFromIndex(at),
    });
  }
};

const ruleOf = (gate: Gate, lints: ReturnType<typeof lintsIn>): LintRule => ({
  meta: { type: "problem", docs: { description: gate.contract } },
  create: (context) => ({
    Program: (program): void => {
      if (lints(gate, context.filename)) {
        reportAll(gate, context, program);
      }
    },
  }),
});

/** @hime5 plover.lint-rules.gates */
const GATES = [...appGates(), designGate];

/** @internal */
export const lintRulesIn = (
  workspaces: readonly Workspace[],
): Readonly<Record<string, LintRule>> => {
  const lints = lintsIn(workspaces);
  return Rec.fromEntries(
    pipe(
      GATES,
      Arr.map((gate): [string, LintRule] => [ruleName(gate), ruleOf(gate, lints)]),
    ),
  );
};

/**
 * @hime5 plover.lint-rules.lint-severities
 * @internal
 */
export const lintSeverities: Readonly<Record<string, "error">> = Rec.fromEntries(
  pipe(
    GATES,
    Arr.map((gate): [string, "error"] => [`plover/${ruleName(gate)}`, "error"]),
  ),
);
