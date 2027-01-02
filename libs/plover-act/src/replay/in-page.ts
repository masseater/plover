import { Context, Effect, Scheduler } from "effect";

/** @hime5 plover.plover-act.replay.in-page.eager */
const EAGER = new Scheduler.MixedScheduler("sync");

/** @internal */
export const inPage = Effect.runPromiseWith(Context.make(Scheduler.Scheduler, EAGER));
