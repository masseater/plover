import { Array as Arr, Option, Record as Rec, pipe } from "effect";
import type { Layer } from "effect";
import type { HttpRouter } from "effect/http";
import type { PageSources } from "security-headers";
import { securityHeadersFor } from "security-headers/http";

import { reportsPath } from "#/shared/config/index.ts";
import type { AnyApp } from "#/shared/model/index.ts";
import { base } from "#/shared/remotes/index.ts";

type Declared = Pick<AnyApp, "csp">;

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
export const pageSourcesOf = (apps: readonly Pick<AnyApp, "csp">[]): PageSources => {
  const all = joined(apps);
  return {
    ...Rec.getSomes({
      image: all((sources) => sources.image),
      frame: all((sources) => sources.frame),
      font: all((sources) => sources.font),
    }),
    report: reportsPath(base),
  };
};

/** @internal */
export const pageSecurityFor = (
  apps: readonly Pick<AnyApp, "csp">[],
): Layer.Layer<never, never, HttpRouter.HttpRouter> => securityHeadersFor(pageSourcesOf(apps));
