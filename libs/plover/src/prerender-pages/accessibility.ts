import type { AxeResults, Result } from "axe-core";
import { Array as Arr, Effect, Option, pipe } from "effect";
import type { Predicate } from "effect";
import { Window } from "happy-dom";

/** @hime5 plover.accessibility.origin */
const ORIGIN = "http://plover.invalid";

/** @hime5 plover.accessibility.offline */
const OFFLINE = {
  disableJavaScriptFileLoading: true,
  disableCSSFileLoading: true,
  disableIframePageLoading: true,
  handleDisabledFileLoadingAsSuccess: true,
};

/** @hime5 plover.accessibility.window-key */
const WINDOW_KEY = Symbol.for("plover.accessibility.window");

/** @hime5 plover.accessibility.scope */
const scope: { window?: unknown; [WINDOW_KEY]?: unknown } = globalThis;

const isWindow: Predicate.Refinement<unknown, Window> = (value): value is Window =>
  value instanceof Window;

/** @hime5 plover.accessibility.window */
const window: Window = pipe(
  Option.liftPredicate(isWindow)(scope[WINDOW_KEY]),
  Option.getOrElse(() => {
    const created = new Window({ url: ORIGIN, settings: OFFLINE });
    scope[WINDOW_KEY] = created;
    return created;
  }),
);

/** @hime5 plover.accessibility.loaded */
const loaded = Effect.acquireUseRelease(
  Effect.sync(() => {
    scope.window = window;
  }),
  () => Effect.promise(() => import("axe-core")),
  () =>
    Effect.sync(() => {
      delete scope.window;
    }),
);

/** @hime5 plover.accessibility.auditor */
const auditor = loaded.pipe(
  Effect.map((module) => module.default),
  Effect.cached,
  Effect.runSync,
);

const withoutScripts = (html: string): string => {
  const document = new window.DOMParser().parseFromString(html, "text/html");
  for (const script of document.querySelectorAll("script")) {
    script.remove();
  }
  return pipe(
    Option.fromNullishOr(document.doctype),
    Option.match({
      onNone: () => document.documentElement.outerHTML,
      onSome: (doctype) => `<!DOCTYPE ${doctype.name}>${document.documentElement.outerHTML}`,
    }),
  );
};

const shown = (page: string, html: string): Effect.Effect<void> =>
  Effect.sync(() => {
    window.happyDOM.setURL(`${ORIGIN}${page}`);
    window.document.open();
    window.document.write(withoutScripts(html));
    window.document.close();
  });

/** @hime5 plover.accessibility.standards */
const STANDARDS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"];

/** @hime5 plover.accessibility.audited */
const audited: Effect.Effect<AxeResults> = auditor.pipe(
  Effect.flatMap((axe) =>
    Effect.promise(() =>
      axe.run({
        runOnly: { type: "tag", values: STANDARDS },
        resultTypes: ["violations"],
        rules: { "color-contrast": { enabled: false } },
      }),
    ),
  ),
);

const described =
  (page: string) =>
  ({ id, help, nodes }: Result): string =>
    `${page} fails the accessibility rule ${id}: ${help} (${pipe(
      nodes,
      Arr.map((node) => node.html),
      Arr.join(", "),
    )})`;

/** @internal */
export const accessibilityProblems = (
  page: string,
  html: string,
): Effect.Effect<readonly string[]> =>
  shown(page, html).pipe(
    Effect.andThen(audited),
    Effect.map(({ violations }) => pipe(violations, Arr.map(described(page)))),
    Effect.withSpan("plover.prerender.accessibility", { attributes: { "url.path": page } }),
  );
