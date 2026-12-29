import { Confirmer } from "@r_masseater/dorvelin";
import { ToastCalls } from "@r_masseater/plover-model/app-definition";
import { Array as Arr, Effect, Stream } from "effect";

import { latePart } from "#/late-parts/index.ts";

/** @hime5 plover.late-overlays.overlays */
const overlays = Effect.promise(() => import("./overlays.ts"));

/** @internal */
export const LateToasts = latePart({
  name: "Toasts",
  load: overlays.pipe(Effect.map(({ Toasts }) => Toasts)),
  wanted: ToastCalls.pipe(
    Effect.map(({ noted }) => noted),
    Stream.unwrap,
  ),
});

/** @internal */
export const LateQuestion = latePart({
  name: "Question",
  load: overlays.pipe(Effect.map(({ Question }) => Question)),
  wanted: Confirmer.pipe(
    Effect.map(({ waiting }) => waiting),
    Stream.unwrap,
    Stream.map((asked) => Arr.isReadonlyArrayNonEmpty(asked)),
  ),
});
