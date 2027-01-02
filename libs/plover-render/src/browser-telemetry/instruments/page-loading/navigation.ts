import { Effect, Option, pipe } from "effect";

import type { Instrument } from "#/browser-telemetry/instruments/instrument.ts";

/** @hime5 plover.navigation.type */
type NavigationKind = "push" | "replace" | "reload" | "traverse";

const isHashChange = (from: URL, to: URL): boolean =>
  from.origin === to.origin &&
  from.pathname === to.pathname &&
  from.search === to.search &&
  from.hash !== to.hash &&
  to.hash !== "";

const patched = (
  method: "pushState" | "replaceState",
  signal: AbortSignal,
  changed: () => void,
): Effect.Effect<void> =>
  Effect.sync(() => {
    const original = history[method];
    history[method] = (...state): void => {
      original.apply(history, state);
      if (!signal.aborted) {
        changed();
      }
    };
  });

const watched = (
  signal: AbortSignal,
  changed: (kind: NavigationKind) => void,
): Effect.Effect<void> => {
  if ("navigation" in globalThis) {
    const entries = globalThis.navigation;
    return Effect.sync(() => {
      entries.addEventListener(
        "currententrychange",
        ({ navigationType }) => {
          changed(
            pipe(
              Option.fromNullishOr(navigationType),
              Option.getOrElse((): NavigationKind => "push"),
            ),
          );
        },
        { signal },
      );
    });
  }
  const traversed = Effect.sync(() => {
    globalThis.addEventListener(
      "popstate",
      () => {
        changed("traverse");
      },
      { signal },
    );
  });
  return Effect.all(
    [
      patched("pushState", signal, () => {
        changed("push");
      }),
      patched("replaceState", signal, () => {
        changed("replace");
      }),
      traversed,
    ],
    { concurrency: 1, discard: true },
  );
};

/** @internal */
export const navigation: Instrument = ({ emit, signal }) => {
  const opened = (): void => {
    emit({
      eventName: "browser.navigation",
      attributes: {
        "url.full": document.documentURI,
        "browser.navigation.same_document": false,
        "browser.navigation.hash_change": false,
      },
    });
  };
  return Effect.suspend(() => {
    const state = { url: location.href };
    const moved = (kind: NavigationKind): void => {
      const from = new URL(state.url);
      const to = new URL(location.href);
      if (from.href === to.href) {
        return;
      }
      state.url = to.href;
      emit({
        eventName: "browser.navigation",
        attributes: {
          "url.full": to.href,
          "browser.navigation.same_document": from.origin === to.origin,
          "browser.navigation.hash_change": isHashChange(from, to),
          "browser.navigation.type": kind,
        },
      });
    };
    return watched(signal, moved).pipe(
      Effect.andThen(
        Effect.sync(() => {
          if (document.readyState === "loading") {
            document.addEventListener("DOMContentLoaded", opened, { once: true, signal });
          } else {
            opened();
          }
        }),
      ),
    );
  });
};
