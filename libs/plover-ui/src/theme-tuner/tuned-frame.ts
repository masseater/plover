import { MODES } from "@r_masseater/plover-theme/define-theme";
import type { Mode } from "@r_masseater/plover-theme/define-theme";
import { Option, Effect, Ref, Schema, Stream } from "effect";
import { Component, Mount } from "effect/ui";

/** @hime5 plover.theme-tuner.tuned-style */
const TUNED_STYLE = "plover-tuned";

/** @hime5 plover.theme-tuner.painted */
const Painted = { css: Schema.String, scheme: Schema.Literals(MODES) };

/**
 * @internal
 * @hime5 plover.plover-ui.src.theme-tuner.tuned-frame.painting
 */
export type Painting = Readonly<{ css: string; scheme: Mode }>;

const newStyle = (document: Document): Element =>
  Object.assign(document.createElement("style"), { id: TUNED_STYLE });

const painted = (document: Document, painting: Painting): Element => {
  const style = document.querySelector(`#${TUNED_STYLE}`) ?? newStyle(document);
  style.textContent = painting.css;
  document.head.insertBefore(style, null);
  document.documentElement.classList.remove(...MODES);
  document.documentElement.classList.add(painting.scheme);
  return style;
};

/**
 * @internal
 */
export const TunedFrame = Mount.make(
  "TunedFrame",
  { args: Painted },
  (frame: HTMLIFrameElement, args, changes) =>
    Effect.gen(function* follow() {
      const latest = yield* Ref.make<Painting>(args);
      const repaint = Ref.get(latest).pipe(
        Effect.flatMap((painting) =>
          Effect.sync(() => {
            for (const document of Option.toArray(Option.fromNullOr(frame.contentDocument))) {
              painted(document, painting);
            }
          }),
        ),
      );
      yield* repaint;
      const followed = Stream.runForEach(changes, (painting) =>
        Ref.set(latest, painting).pipe(Effect.andThen(repaint)),
      );
      const loaded = Stream.fromEventListener(frame, "load").pipe(Stream.runForEach(() => repaint));
      yield* Effect.all([followed, loaded], { concurrency: "unbounded", discard: true });
      return Component.noop;
    }),
);
