import type { Check, PloverDiagnostic } from "#/split-build/index.ts";

/** @internal */
export type Finding = typeof PloverDiagnostic.Type;

/** @hime5 plover.harness.first-place */
const FIRST_PLACE = 1;

/** @internal */
export const findingOf =
  (check: Check, file: string) =>
  (problem: string): Finding => ({
    invariantId: check.invariantId,
    file,
    line: FIRST_PLACE,
    column: FIRST_PLACE,
    problem,
    expectedContract: check.contract,
    fixExample: check.fix,
  });
