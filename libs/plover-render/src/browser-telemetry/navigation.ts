import { Option, pipe } from "effect";

import type { Instrument } from "./instrument.ts";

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
): void => {
  const original = history[method];
  history[method] = (...state): void => {
    original.apply(history, state);
    if (!signal.aborted) {
      changed();
    }
  };
};

const watched = (signal: AbortSignal, changed: (kind: NavigationKind) => void): void => {
  if ("navigation" in globalThis) {
    globalThis.navigation.addEventListener(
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
    return;
  }
  patched("pushState", signal, () => {
    changed("push");
  });
  patched("replaceState", signal, () => {
    changed("replace");
  });
  globalThis.addEventListener(
    "popstate",
    () => {
      changed("traverse");
    },
    { signal },
  );
};

/** @internal */
export const navigation: Instrument = ({ emit, signal }) => {
  const state = { url: location.href };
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
  watched(signal, moved);
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", opened, { once: true, signal });
  } else {
    opened();
  }
};
