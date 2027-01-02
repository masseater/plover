import { Effect, Layer, Option, pipe } from "effect";
import type { Route } from "effect/ui";

const skippable = (transition: ViewTransition): Effect.Effect<void> =>
  Effect.promise(() => transition.ready).pipe(Effect.ignoreCause);

const pathOf = (url: string): string => {
  const { pathname, search } = new URL(url);
  return `${pathname}${search}`;
};

const leadsToPage = (routes: Route.AnyUnion, { activation }: PageSwapEvent): boolean =>
  pipe(
    Option.fromNullishOr(activation),
    Option.flatMap(({ entry }) => Option.fromNullishOr(entry.url)),
    Option.flatMap((url) => routes.resolve(pathOf(url))),
    Option.exists(({ notFound }) => !notFound),
  );

const left = (routes: Route.AnyUnion, event: PageSwapEvent): Effect.Effect<void> =>
  Effect.sync(() => {
    for (const transition of Option.toArray(Option.fromNullishOr(event.viewTransition))) {
      Effect.runFork(skippable(transition));
      if (!leadsToPage(routes, event)) {
        transition.skipTransition();
      }
    }
  });

/** @internal */
export const leavingPage = (routes: Route.AnyUnion): Layer.Layer<never> =>
  Layer.effectDiscard(
    Effect.sync(() => {
      globalThis.addEventListener("pageswap", (event) => {
        Effect.runFork(left(routes, event));
      });
    }),
  );
