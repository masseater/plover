import type { AxeResults, Result } from "axe-core";
import { Array as Arr, Effect, String as Str, pipe } from "effect";
import { Window } from "happy-dom";

/** @hime5 plover.accessibility.origin */
const ORIGIN = "http://plover.invalid";

/** @hime5 plover.accessibility.script */
const SCRIPT = /<script\b[^>]*>[\s\S]*?<\/script>/giu;

/** @hime5 plover.accessibility.offline */
const OFFLINE = {
  disableJavaScriptFileLoading: true,
  disableCSSFileLoading: true,
  disableIframePageLoading: true,
  handleDisabledFileLoadingAsSuccess: true,
};

/** @hime5 plover.accessibility.window */
const window = new Window({ url: ORIGIN, settings: OFFLINE });

/** @hime5 plover.accessibility.scope */
const scope: { window?: unknown } = globalThis;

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

const shown = (page: string, html: string): Effect.Effect<void> =>
  Effect.sync(() => {
    window.happyDOM.setURL(`${ORIGIN}${page}`);
    window.document.open();
    window.document.write(pipe(html, Str.replaceAll(SCRIPT, "")));
    window.document.close();
  });

/** @hime5 plover.accessibility.audited */
const audited: Effect.Effect<AxeResults> = auditor.pipe(
  Effect.flatMap((axe) =>
    Effect.promise(() =>
      axe.run({ resultTypes: ["violations"], rules: { "color-contrast": { enabled: false } } }),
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
