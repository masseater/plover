import { Array as Arr, Effect, Option, Record as Rec, String as Str, pipe } from "effect";

import { BuildError } from "#/build-error/index.ts";

/** @hime5 plover.opt-out.feature */
type Feature = "login";

/**
 * @hime5 plover.opt-out.opt-out
 * @internal
 */
export type OptOut = Readonly<Partial<Record<Feature, string>>>;

/**
 * @hime5 plover.opt-out.options
 * @internal
 */
export interface OptOutOptions {
  readonly optOut?: OptOut;
}

/** @hime5 plover.opt-out.shortest-reason */
const SHORTEST_REASON = 8;

const isReason = (text: string): boolean => Str.length(Str.trim(text)) >= SHORTEST_REASON;

/** @internal */
export const optedOutOf = ({ optOut = {} }: OptOutOptions): Effect.Effect<OptOut, BuildError> =>
  pipe(
    Rec.toEntries<string, string>(optOut),
    Arr.findFirst(([, reason]) => !isReason(reason)),
    Option.match({
      onNone: () => Effect.succeed(optOut),
      onSome: ([feature]) =>
        BuildError.make({
          message: `vite.config.ts [plover/opt-out/reason] optOut.${feature} needs the reason the app goes without it, in at least ${SHORTEST_REASON} characters.`,
        }),
    }),
  );
