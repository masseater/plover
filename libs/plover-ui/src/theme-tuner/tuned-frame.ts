import { Effect, Ref, Schema, Stream } from "effect";
import { Component, Mount } from "effect/ui";

/** @hime5 plover.theme-tuner.tuned-style */
const TUNED_STYLE = "plover-tuned";

/** @hime5 plover.theme-tuner.schemes */
const SCHEMES = ["light", "dark"] as const;

/** @hime5 plover.theme-tuner.painted */
const Painted = { css: Schema.String, scheme: Schema.Literals(SCHEMES) };

/** @internal */
export type Painting = Readonly<{ css: string; scheme: (typeof SCHEMES)[number] }>;

const newStyle = (document: Document): Element =>
  Object.assign(document.createElement("style"), { id: TUNED_STYLE });

const paint = (frame: HTMLIFrameElement, painting: Painting): void => {
  const document = frame.contentDocument;
  if (document === null) {
    return;
  }
  const style = document.querySelector(`#${TUNED_STYLE}`) ?? newStyle(document);
  style.textContent = painting.css;
  document.head.insertBefore(style, null);
  document.documentElement.classList.remove(...SCHEMES);
  document.documentElement.classList.add(painting.scheme);
};

/**
 * @hime5 plover.theme-tuner.tuned-frame
 * @internal
 */
export const TunedFrame = Mount.make(
  "TunedFrame",
  { args: Painted },
  (frame: HTMLIFrameElement, args, changes) =>
    Effect.gen(function* painted() {
      const latest = yield* Ref.make<Painting>(args);
      const repaint = Ref.get(latest).pipe(
        Effect.flatMap((painting) =>
          Effect.sync(() => {
            paint(frame, painting);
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
