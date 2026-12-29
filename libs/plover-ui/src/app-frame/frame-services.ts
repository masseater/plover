import { confirmerLayer } from "@r_masseater/dorvelin";
import { ToastCalls } from "@r_masseater/plover-model/app-definition";
import type { FrameServices } from "@r_masseater/plover-model/app-definition";
import { Context, Effect, Layer, SubscriptionRef } from "effect";
import { Toaster } from "effect/ui/kit";

/** @hime5 plover.frame-services.toast-calls-layer */
const toastCallsLayer = Layer.effect(
  ToastCalls,
  SubscriptionRef.make(false).pipe(
    Effect.map((called) =>
      ToastCalls.of({
        note: SubscriptionRef.set(called, true),
        noted: SubscriptionRef.changes(called),
      }),
    ),
  ),
);

/** @hime5 plover.frame-services.toaster-layer */
const toasterLayer = Layer.effect(
  Toaster,
  Effect.gen(function* noting() {
    const { note } = yield* ToastCalls;
    const context = yield* Layer.build(Toaster.layer);
    const toaster = Context.get(context, Toaster);
    return Toaster.of({
      ...toaster,
      add: (toast) => toaster.add(toast).pipe(Effect.andThen(note)),
    });
  }),
);

/**
 * @hime5 plover.frame-services.frame-services
 * @internal
 */
export const frameServices: Layer.Layer<FrameServices> = Layer.mergeAll(
  toasterLayer.pipe(Layer.provideMerge(toastCallsLayer)),
  confirmerLayer,
);
