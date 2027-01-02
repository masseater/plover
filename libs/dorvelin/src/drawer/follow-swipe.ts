import { Array as Arr, Effect, Option, Schema, String as Str, pipe } from "effect";
import type { Scope } from "effect";
import { Component, Mount } from "effect/ui";

import { hexOf, mixedColor, parseColor } from "#/color/index.ts";
import { held } from "#/motion/index.ts";
import { FULL_SHARE, LOWEST_ALLOWED, NO_AMOUNT } from "#/numbers.ts";

/** @hime5 dorvelin.drawer.stretch */
const STRETCH = "--drawer-stretch";

/** @hime5 dorvelin.drawer.stretch-digits */
const DIGITS = 4;

/** @hime5 dorvelin.drawer.theme-color-meta */
const THEME_COLOR = "meta[name=theme-color]";

/**
 * @hime5 dorvelin.drawer.stretched-style
 * @internal
 */
export const STRETCHED_STYLE = {
  "animation-play-state": "paused",
  "animation-duration": "1s",
  "animation-delay": `calc(var(${STRETCH}, 0) * -1s)`,
  "animation-timing-function": "linear",
  "animation-fill-mode": "both",
} as const;

const pixels = (popup: HTMLElement, name: string): number => {
  const text = pipe(popup.style.getPropertyValue(name), Str.replace("px", ""));
  return pipe(
    Number(text),
    Option.liftPredicate(Number.isFinite),
    Option.getOrElse(() => NO_AMOUNT),
  );
};

const stretchOf = (popup: HTMLElement): number => {
  const across = Math.abs(pixels(popup, "--drawer-swipe-movement-x")) / popup.offsetWidth;
  const along = Math.abs(pixels(popup, "--drawer-swipe-movement-y")) / popup.offsetHeight;
  return held(Math.max(across, along), LOWEST_ALLOWED, FULL_SHARE);
};

const tinted = (from: string, to: string, amount: number): Option.Option<string> =>
  pipe(
    Option.all([parseColor(from), parseColor(to)]),
    Option.map(([start, end]) => hexOf(mixedColor(start, end, amount))),
  );

const metaIn = (popup: HTMLElement): Option.Option<HTMLMetaElement> =>
  pipe(
    Arr.fromIterable(popup.ownerDocument.querySelectorAll<HTMLMetaElement>(THEME_COLOR)),
    Arr.findFirst(({ media }) => globalThis.matchMedia(media).matches),
  );

const following = (popup: HTMLElement, themeColor: string): (() => void) => {
  const meta = pipe(
    metaIn(popup),
    Option.map((element) => ({ element, color: element.content })),
  );
  const tint = (amount: number): void => {
    pipe(
      meta,
      Option.map(({ element, color }) => {
        element.content = pipe(
          tinted(color, themeColor, amount),
          Option.getOrElse(() => color),
        );
        return element;
      }),
    );
  };
  const follow = (): void => {
    const stretch = stretchOf(popup).toFixed(DIGITS);
    if (popup.style.getPropertyValue(STRETCH) !== stretch) {
      popup.style.setProperty(STRETCH, stretch);
      tint(FULL_SHARE - Number(stretch));
    }
  };
  const observer = new MutationObserver(follow);
  observer.observe(popup, { attributes: true, attributeFilter: ["style"] });
  follow();
  return () => {
    observer.disconnect();
    tint(NO_AMOUNT);
  };
};

/** @internal */
export const FollowSwipe = Mount.make(
  "DorvelinFollowSwipe",
  { args: { themeColor: Schema.optional(Schema.String) } },
  (popup: HTMLElement, { themeColor = "" }): Effect.Effect<Component.Noop, never, Scope.Scope> =>
    pipe(
      Effect.acquireRelease(
        Effect.sync(() => following(popup, themeColor)),
        (stop) => Effect.sync(stop),
      ),
      Effect.as(Component.noop),
    ),
);
