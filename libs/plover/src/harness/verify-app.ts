import type { App } from "@r_masseater/plover-model/app-definition";
import type { AppGraphOf } from "@r_masseater/plover-model/app-graph";
import { Array as Arr, Effect, Option, Random, Schema, pipe } from "effect";

import { diagnosticsText, diagnosticOf } from "#/build-error/index.ts";
import type { Check, Diagnostic } from "#/build-error/index.ts";
import { nodeServices } from "#/node-services.ts";
import {
  builtApp,
  graphIn,
  launchedBrowser,
  servedApp,
  staticPagesIn,
} from "#/serve-built-app/index.ts";
import type { AppUnderTest } from "#/serve-built-app/index.ts";

import { apiFindings } from "./api-oracle.ts";
import { scenarioOf, seedOf } from "./seeded-runtime.ts";
import type { Scenario } from "./seeded-runtime.ts";
import { uiFindings } from "./ui-oracle.ts";

/** @stability experimental */
export type ServedApp = Pick<App, "site">;

/**
 * @hime5 plover.harness.verify-options
 * @stability experimental
 */
export interface VerifyOptions extends AppUnderTest {
  readonly app: ServedApp;
  readonly seed?: number;
  readonly knownDefects?: Readonly<Record<string, string>>;
}

const taggedError = Schema.TaggedError;

/** @stability experimental */
export class OracleFailed extends taggedError<OracleFailed, { readonly brand: unique symbol }>()(
  "OracleFailed",
  { message: Schema.String },
  { identifier: "OracleFailed" },
) {}

/** @hime5 plover.harness.defect-invariant */
const DEFECT_INVARIANT = "plover:oracle/defect";

/** @hime5 plover.harness.served-check */
const SERVED_CHECK: Check = {
  invariantId: "plover:oracle/served",
  contract: "The Worker built from root serves the app the oracle is given",
  fix: "verifyPloverApp({ root: <the app's workspace>, app })",
};

const servedOnly = (
  graph: AppGraphOf,
  app: ServedApp,
): readonly [AppGraphOf, readonly Diagnostic[]] => {
  const apps = pipe(
    graph.apps,
    Arr.filter((node) => node.site === app.site.name),
  );
  if (Arr.isReadonlyArrayNonEmpty(apps)) {
    return [{ ...graph, apps }, []];
  }
  return [
    graph,
    [diagnosticOf(SERVED_CHECK, app.site.name)(`The built Worker does not serve ${app.site.name}`)],
  ];
};

const expected =
  (knownDefects: Readonly<Record<string, string>>) =>
  (finding: Diagnostic): boolean =>
    finding.invariantId === DEFECT_INVARIANT && finding.file in knownDefects;

const failedWith = (scenario: Scenario, findings: readonly Diagnostic[]): OracleFailed =>
  OracleFailed.make({
    message: `${diagnosticsText(findings)}\nPLOVER_SEED=${scenario.seed.toString()} reproduces this run (${scenario.instant} in ${scenario.timeZone})`,
  });

const verdict = (
  scenario: Scenario,
  findings: readonly Diagnostic[],
): Effect.Effect<void, OracleFailed> =>
  pipe(
    Option.liftPredicate(findings, Arr.isReadonlyArrayNonEmpty),
    Option.match({
      onNone: () => Effect.void,
      onSome: (found) => Effect.fail(failedWith(scenario, found)),
    }),
  );

/** @stability experimental */
export const verifyPloverApp = (options: VerifyOptions): Promise<void> =>
  Effect.gen(function* verified() {
    const scenario = yield* Option.match(Option.fromUndefinedOr(options.seed), {
      onNone: () => seedOf,
      onSome: Effect.succeed,
    }).pipe(Effect.flatMap(scenarioOf));
    yield* builtApp(options.root, scenario.seed);
    const [graph, served] = yield* graphIn(options.root).pipe(
      Effect.map((built) => servedOnly(built, options.app)),
    );
    const staticPages = yield* staticPagesIn(options.root);
    const miniflare = yield* servedApp(options, graph.base);
    const origin = yield* Effect.promise(() => miniflare.ready);
    const browser = yield* launchedBrowser;
    const api = yield* apiFindings(miniflare, origin, graph).pipe(Random.withSeed(scenario.seed));
    const ui = yield* uiFindings(browser, origin, { graph, scenario, staticPages });
    yield* verdict(
      scenario,
      pipe(
        [...served, ...api, ...ui],
        Arr.filter((finding) => !expected(options.knownDefects ?? {})(finding)),
      ),
    );
  }).pipe(Effect.scoped, Effect.provide(nodeServices), Effect.runPromise);
