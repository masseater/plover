import { CurrentClient, CurrentPrincipal } from "@r_masseater/plover-model/access.ts";
import { refusalAudited } from "@r_masseater/plover-model/compliance/index.ts";
import { Clock, Effect, HashSet, MutableRef, Option } from "effect";
import type { Cause } from "effect";

import { refusalOf } from "#/hide-defects/index.ts";

/** @hime5 plover.refusals.millis-per-minute */
const MILLIS_PER_MINUTE = 60_000;

/** @hime5 plover.refusals.most-per-minute */
const MOST_PER_MINUTE = 60;

/** @hime5 plover.refusals.first-minute */
const FIRST_MINUTE = 0;

/** @hime5 plover.refusals.recorded */
type Recorded = Readonly<{ minute: number; slots: HashSet.HashSet<string> }>;

/** @hime5 plover.refusals.recorded-lately */
const recordedLately = MutableRef.make<Recorded>({ minute: FIRST_MINUTE, slots: HashSet.empty() });

const slotsOf = (minute: number): HashSet.HashSet<string> =>
  recordedLately.pipe(
    MutableRef.get,
    Option.liftPredicate((lately: Recorded) => lately.minute === minute),
    Option.map(({ slots }) => slots),
    Option.getOrElse(() => HashSet.empty<string>()),
  );

const isNew =
  (slot: string) =>
  (now: number): boolean => {
    const minute = Math.floor(now / MILLIS_PER_MINUTE);
    const slots = slotsOf(minute);
    if (HashSet.has(slots, slot) || HashSet.size(slots) >= MOST_PER_MINUTE) {
      return false;
    }
    MutableRef.set(recordedLately, { minute, slots: HashSet.add(slots, slot) });
    return true;
  };

const recorded = (command: string): Effect.Effect<void> =>
  CurrentPrincipal.pipe(
    Effect.flatten,
    Effect.flatMap((principal) => refusalAudited(command, principal)),
  );

const recordedOnce = (command: string): Effect.Effect<void> =>
  CurrentClient.pipe(
    Effect.flatMap((client) => {
      const worthIt = Clock.currentTimeMillis.pipe(Effect.map(isNew(`${client} ${command}`)));
      return recorded(command).pipe(Effect.when(worthIt));
    }),
    Effect.asVoid,
  );

/** @internal */
export const refusalRecorded =
  (command: string) =>
  (cause: Cause.Cause<unknown>): Effect.Effect<void> =>
    cause.pipe(
      refusalOf,
      Option.match({ onNone: () => Effect.void, onSome: () => recordedOnce(command) }),
    );
