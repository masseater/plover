import { Effect, pipe } from "effect";
import { Toaster as KitToaster } from "effect/ui/kit";
import type { ToastData as KitToastData } from "effect/ui/kit";

/** @stability experimental */
export type ToastWords = Omit<KitToastData, "id">;

/** @stability experimental */
export interface TrackedToast<Value, Failure> {
  readonly id: string;
  readonly pending: ToastWords;
  readonly success: (value: Value) => ToastWords;
  readonly failure: (error: Failure) => ToastWords;
  readonly defect?: (defect: unknown) => ToastWords;
}

/** @hime5 dorvelin.toast.settled-timeout */
const SETTLED = 5000;

/** @hime5 dorvelin.toast.never */
const NEVER = 0;

/** @hime5 dorvelin.toast.unfinished */
const UNFINISHED: ToastWords = { title: "Something went wrong" };

/** @stability experimental */
export const trackedByToast =
  <Value, Failure>({
    id,
    pending,
    success,
    failure,
    defect = (): ToastWords => UNFINISHED,
  }: TrackedToast<Value, Failure>) =>
  <Needs>(
    effect: Effect.Effect<Value, Failure, Needs>,
  ): Effect.Effect<Value, Failure, Needs | KitToaster> =>
    KitToaster.use((toaster) => {
      const settle = (type: string, words: ToastWords): Effect.Effect<void> =>
        toaster.update({ type, timeout: SETTLED, ...words, id });
      return pipe(
        toaster.add({ type: "pending", timeout: NEVER, ...pending, id }),
        Effect.andThen(effect),
        Effect.tap((value) => settle("success", success(value))),
        Effect.tapError((reason) => settle("error", failure(reason))),
        Effect.tapDefect((reason) => settle("error", defect(reason))),
        Effect.onInterrupt(() => toaster.close(id)),
      );
    });
