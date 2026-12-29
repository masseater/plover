import { Context, Effect, Layer, Ref } from "effect";

export class Footing extends Context.Service<
  Footing,
  { readonly collapse: Effect.Effect<void>; readonly collapsed: Effect.Effect<boolean> }
>()("plover-todo/failures/footing") {}

/** @hime5 plover-todo.footing.footing-layer */
export const footingLayer = Layer.effect(
  Footing,
  Ref.make(false).pipe(
    Effect.map((fallen) => ({
      collapse: Ref.set(fallen, true),
      collapsed: Ref.getAndSet(fallen, false),
    })),
  ),
);
