import { Effect, pipe } from "effect";
import { Toaster as KitToaster } from "effect/ui/kit";
import type { ToastData as KitToastData } from "effect/ui/kit";

/** @stability experimental */
export type Words = Omit<KitToastData, "id">;

/** @stability experimental */
export interface TrackedToast<Value, Failure> {
  readonly id: string;
  readonly pending: Words;
  readonly success: (value: Value) => Words;
  readonly failure: (error: Failure) => Words;
}

/** @hime5 dorvelin.toast.settled-timeout */
const SETTLED = 5000;

/** @hime5 dorvelin.toast.never */
const NEVER = 0;

/** @stability experimental */
export const trackedByToast =
  <Value, Failure>({ id, pending, success, failure }: TrackedToast<Value, Failure>) =>
  <Needs>(
    effect: Effect.Effect<Value, Failure, Needs>,
  ): Effect.Effect<Value, Failure, Needs | KitToaster> =>
    KitToaster.use((toaster) => {
      const settle = (type: string, words: Words): Effect.Effect<void> =>
        toaster.update({ type, timeout: SETTLED, ...words, id });
      return pipe(
        toaster.add({ type: "pending", timeout: NEVER, ...pending, id }),
        Effect.andThen(effect),
        Effect.tap((value) => settle("success", success(value))),
        Effect.tapError((reason) => settle("error", failure(reason))),
        Effect.onInterrupt(() => toaster.close(id)),
      );
    });
