import { Array as Arr, Record as Rec, String as Str, pipe } from "effect";
import type { ESTree } from "vite/rolldown/utils";

import { checks } from "./source-gate.ts";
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
  readonly cwd: string;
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
  for (const { at, problem, fix } of gate.findings(program, context.sourceCode.text)) {
    context.report({ message: `${problem} ${fix}`, loc: context.sourceCode.getLocFromIndex(at) });
  }
};

const ruleOf = (gate: Gate): LintRule => ({
  meta: { type: "problem", docs: { description: gate.contract } },
  create: (context) => ({
    Program: (program): void => {
      if (checks(gate, context.cwd, context.filename)) {
        reportAll(gate, context, program);
      }
    },
  }),
});

/** @hime5 plover.lint-rules.gates */
const GATES = appGates();

/**
 * @hime5 plover.lint-rules.lint-rules
 * @internal
 */
export const lintRules: Readonly<Record<string, LintRule>> = Rec.fromEntries(
  pipe(
    GATES,
    Arr.map((gate): [string, LintRule] => [ruleName(gate), ruleOf(gate)]),
  ),
);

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
