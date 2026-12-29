import { Effect, Scheduler } from "effect";

/** @hime5 plover.plover-act.replay.in-page.eager */
const EAGER = new Scheduler.MixedScheduler("sync");

/** @internal */
export const inPage = <Success>(effect: Effect.Effect<Success>): Promise<Success> =>
  Effect.runPromise(effect.pipe(Effect.provideService(Scheduler.Scheduler, EAGER)));
