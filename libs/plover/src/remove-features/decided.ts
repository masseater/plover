import type { AppGraphOf } from "@r_masseater/plover-model/app-graph";
import { Array as Arr, Effect, Predicate, pipe } from "effect";

import { APP } from "#/app-files/index.ts";
import { BuildError } from "#/build-error/index.ts";

import type { OptOut } from "./opt-out.ts";

/** @hime5 plover.decided.undecided */
const UNDECIDED = `${APP} [plover/login/undecided] plover signs people in, but pages() names no sign-in page. Give pages() login: { page: "SignIn" }, or write optOut: { login: "<why nobody signs in>" } in the plover() of vite.config.ts.`;

/** @hime5 plover.decided.opted-out */
const OPTED_OUT = `${APP} [plover/login/opted-out] pages() names a sign-in page, but the plover() of vite.config.ts opts out of login. Remove one of the two.`;

/** @hime5 plover.decided.choice */
interface Choice {
  readonly signsIn: boolean;
  readonly isOut: boolean;
}

/** @internal */
export const decisionOn = ({ signsIn, isOut }: Choice): Effect.Effect<void, BuildError> => {
  if (signsIn !== isOut) {
    return Effect.void;
  }
  if (isOut) {
    return BuildError.make({ message: OPTED_OUT });
  }
  return BuildError.make({ message: UNDECIDED });
};

/** @internal */
export const featuresDecided = (
  { apps }: Pick<AppGraphOf, "apps">,
  optOut: OptOut,
): Effect.Effect<void, BuildError> =>
  decisionOn({
    signsIn: pipe(
      apps,
      Arr.some((app) => Predicate.isNotUndefined(app.login)),
    ),
    isOut: Predicate.isNotUndefined(optOut.login),
  });
