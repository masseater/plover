import { Context } from "effect";
import type { Effect, Stream } from "effect";

/** @internal */
export class ToastCalls extends Context.Service<
  ToastCalls,
  {
    readonly note: Effect.Effect<void>;
    readonly noted: Stream.Stream<boolean>;
  }
>()("@r_masseater/plover-model/app-definition/toast-calls/ToastCalls") {}
