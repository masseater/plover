import { Array as Arr, Option, Schema, pipe } from "effect";

const taggedError = Schema.TaggedError;

/**
 * @hime5 plover.build-error.plover-diagnostic
 * @stability experimental
 */
export const PloverDiagnostic = Schema.Struct({
  invariantId: Schema.String,
  file: Schema.String,
  line: Schema.Finite,
  column: Schema.Finite,
  problem: Schema.String,
  expectedContract: Schema.String,
  fixExample: Schema.String,
});

/** @internal */
export type Diagnostic = typeof PloverDiagnostic.Type;

/** @hime5 plover.build-error.diagnostic-line */
const DiagnosticLine = Schema.fromJsonString(PloverDiagnostic);

const encodeLine = Schema.encodeOption(DiagnosticLine);

/** @internal */
export const diagnosticsText = (diagnostics: readonly Diagnostic[]): string =>
  pipe(
    diagnostics,
    Arr.map((diagnostic) => Option.getOrElse(encodeLine(diagnostic), () => diagnostic.problem)),
    Arr.join("\n"),
  );

/**
 * @hime5 plover.build-error.check
 * @internal
 */
export interface Check {
  readonly invariantId: string;
  readonly contract: string;
  readonly fix: string;
}

/** @hime5 plover.build-error.first-place */
const FIRST_PLACE = 1;

/** @internal */
export const diagnosticOf =
  (check: Check, file: string) =>
  (problem: string): Diagnostic => ({
    invariantId: check.invariantId,
    file,
    line: FIRST_PLACE,
    column: FIRST_PLACE,
    problem,
    expectedContract: check.contract,
    fixExample: check.fix,
  });

/** @internal */
export const checkReport =
  (check: Check, file: string) =>
  (problems: readonly string[]): string =>
    pipe(problems, Arr.map(diagnosticOf(check, file)), diagnosticsText);

/** @internal */
export class BuildError extends taggedError<BuildError, { readonly brand: unique symbol }>()(
  "BuildError",
  { message: Schema.String },
  { identifier: "BuildError" },
) {}
