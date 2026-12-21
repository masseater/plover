import { reportsPath, speculationRulesPath } from "@r_masseater/plover-model/config/index.ts";
import type { AnyApp } from "@r_masseater/plover-model/model/index.ts";
import { POLICY_NAME } from "@r_masseater/plover-render/trusted-types.ts";
import { serverPageHeaders } from "@r_masseater/workers-otel/security-headers";
import type { PageSources } from "@r_masseater/workers-otel/security-headers";
import { isHtml, securityHeadersFor } from "@r_masseater/workers-otel/security-headers/http";
import { Array as Arr, Effect, Layer, Option, Record as Rec, pipe } from "effect";
import { HttpEffect, HttpRouter, HttpServerResponse } from "effect/http";

import { base } from "#/remotes/index.ts";

/** @internal */
export type Declared = Pick<AnyApp, "csp" | "published">;

/**
 * @hime5 plover.page-security.stage-style
 * @internal
 */
export const STAGE_STYLE = "'sha256-03H/EKQ3LJuQsQVJzaVxXiTovqZXv4fPdrGh2+TOZOc='";

/** @hime5 plover.page-security.choose */
type Choose = (sources: PageSources) => readonly string[] | undefined;

const declaredIn =
  (pick: Choose) =>
  ({ csp }: Declared): Option.Option<readonly string[]> =>
    pipe(Option.fromNullishOr(csp), Option.flatMapNullishOr(pick));

const joined =
  (apps: readonly Declared[]) =>
  (pick: Choose): Option.Option<readonly string[]> => {
    const declared = pipe(apps, Arr.map(declaredIn(pick)), Arr.getSomes);
    return pipe(
      Option.liftPredicate(declared, Arr.isReadonlyArrayNonEmpty),
      Option.map(Arr.flatten),
    );
  };

/** @internal */
export const anyPublished = (apps: readonly Declared[]): boolean =>
  pipe(
    apps,
    Arr.some(({ published }) => published === true),
  );

const speculating = (apps: readonly Declared[]): Option.Option<string> =>
  Option.liftPredicate(speculationRulesPath(base), () => anyPublished(apps));

const declaredStyles = (
  all: (pick: Choose) => Option.Option<readonly string[]>,
): readonly string[] =>
  Option.getOrElse(
    all((sources) => sources.style),
    (): readonly string[] => [],
  );

/** @internal */
export const pageSourcesOf = (apps: readonly Declared[]): PageSources => {
  const all = joined(apps);
  const style = Arr.append(declaredStyles(all), STAGE_STYLE);
  return {
    ...Rec.getSomes({
      image: all((sources) => sources.image),
      frame: all((sources) => sources.frame),
      script: all((sources) => sources.script),
      style: Option.some(style),
      worker: all((sources) => sources.worker),
      font: all((sources) => sources.font),
      connect: all((sources) => sources.connect),
    }),
    ...Rec.getSomes({ speculationRules: speculating(apps) }),
    report: reportsPath(base),
  };
};

/** @hime5 plover.page-security.policy-header */
const POLICY = "Content-Security-Policy";

/** @hime5 plover.page-security.trusted-types */
const TRUSTED_TYPES = `require-trusted-types-for 'script'; trusted-types ${POLICY_NAME}`;

const policyOf = (apps: readonly Declared[]): string => {
  const headers = serverPageHeaders(pageSourcesOf(apps));
  return pipe(
    Option.fromNullishOr(headers[POLICY]),
    Option.match({
      onNone: () => TRUSTED_TYPES,
      onSome: (declared) => `${declared}; ${TRUSTED_TYPES}`,
    }),
  );
};

/** @internal */
export const pageHeadersOf = (apps: readonly Declared[]): Readonly<Record<string, string>> => ({
  ...serverPageHeaders(pageSourcesOf(apps)),
  [POLICY]: policyOf(apps),
});

const trustedTypesOnly = (policy: string): Layer.Layer<never, never, HttpRouter.HttpRouter> =>
  HttpRouter.middleware(
    (effect) =>
      HttpEffect.withPreResponseHandler(effect, (_request, response) => {
        if (isHtml(response)) {
          return Effect.succeed(response.pipe(HttpServerResponse.setHeader(POLICY, policy)));
        }
        return Effect.succeed(response);
      }),
    { global: true },
  );

/** @internal */
export const pageSecurityFor = (
  apps: readonly Declared[],
): Layer.Layer<never, never, HttpRouter.HttpRouter> =>
  Layer.mergeAll(trustedTypesOnly(policyOf(apps)), securityHeadersFor(pageSourcesOf(apps)));
