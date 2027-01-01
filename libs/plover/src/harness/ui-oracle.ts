import type { AppGraphOf } from "@r_masseater/plover-model/app-graph";
import { apiPath, rpcPath } from "@r_masseater/plover-model/framework-paths";
import type { Path as BasePath } from "@r_masseater/plover-model/framework-paths";
import { PSEUDO_LOCALE } from "@r_masseater/plover-model/i18n";
import { Array as Arr, Effect, Random, String as Str, Struct, pipe } from "effect";
import type { Browser, BrowserContext, Page, Route } from "playwright-core";

import type { Check, Diagnostic } from "#/build-error/index.ts";
import { diagnosticOf } from "#/build-error/index.ts";
import { accessibilityProblems, checkedPage, untranslatedIn } from "#/prerender-pages/index.ts";
import { isAmong, visitedPages } from "#/sample-pages.ts";

import { LIVE_WAIT, contextFor, done, opened, urlOf, waited } from "./browse-screen.ts";
import type { Place, Run, Scheme, Screen } from "./browse-screen.ts";
import { commandFindings } from "./command-oracle.ts";

/** @hime5 plover.harness.ui-oracle.cell */
interface Cell extends Screen {
  readonly scheme: Scheme;
  readonly state: keyof typeof STATES;
}

/** @hime5 plover.harness.ui-oracle.seen */
interface Seen {
  readonly html: string;
  readonly errors: readonly string[];
  readonly violations: readonly string[];
  readonly overflowing: string;
  readonly unsettled: readonly string[];
  readonly erased: readonly string[];
}

/** @hime5 plover.harness.ui-oracle.unavailable */
const UNAVAILABLE = 503;

/** @hime5 plover.harness.ui-oracle.violations-key */
const VIOLATIONS_KEY = "__ploverViolations";

/** @hime5 plover.harness.ui-oracle.collect-violations */
const COLLECT_VIOLATIONS = `globalThis.${VIOLATIONS_KEY} = []; document.addEventListener("securitypolicyviolation", (event) => globalThis.${VIOLATIONS_KEY}.push(event.violatedDirective + " " + event.blockedURI));`;

/** @hime5 plover.harness.ui-oracle.read-violations */
const READ_VIOLATIONS = `globalThis.${VIOLATIONS_KEY} ?? []`;

/** @hime5 plover.harness.ui-oracle.read-overflow */
const READ_OVERFLOW = `(() => {
  const root = document.documentElement;
  if (root.scrollWidth <= root.clientWidth) return "";
  const clipped = (node) => { for (let up = node.parentElement; up && up !== document.body; up = up.parentElement) { if (getComputedStyle(up).overflowX !== "visible") return true; } return false; };
  const wide = [...document.body.querySelectorAll("*")].filter((node) => node.getBoundingClientRect().right > root.clientWidth + 1 && !clipped(node));
  const innermost = wide.filter((node) => !wide.some((other) => other !== node && node.contains(other)));
  return innermost.slice(0, 3).map((node) => node.outerHTML.slice(0, 200)).join(", ") || "<html>";
})()`;

/** @hime5 plover.harness.ui-oracle.read-erased */
const READ_ERASED = `(async () => {
  const typable = 'textarea, input:is(:not([type]), [type="text"], [type="search"], [type="email"], [type="url"], [type="tel"], [type="password"], [type="number"])';
  const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
  const erased = [];
  for (const field of document.querySelectorAll(typable)) {
    if (!field.matches(":enabled:read-write") || !field.checkVisibility()) continue;
    const before = field.value;
    let typed = before;
    field.addEventListener("input", () => { typed = field.value; }, { capture: true, once: true });
    field.focus();
    document.execCommand("insertText", false, "1");
    await frame();
    await frame();
    await frame();
    if (typed !== before && field.isConnected && field.value === before) erased.push(field.outerHTML.slice(0, 200));
  }
  return erased;
})()`;

/** @hime5 plover.harness.ui-oracle.failed-body */
const FAILED_BODY = '{"type":"about:blank","title":"Service Unavailable","status":503}';

/** @hime5 plover.harness.ui-oracle.page-error-check */
const PAGE_ERROR_CHECK: Check = {
  invariantId: "plover:oracle/page-error",
  contract:
    "No screen throws an uncaught error in the browser, whatever its data, language or color scheme",
  fix: "Show a failed query through FailedState instead of letting it throw",
};

/** @hime5 plover.harness.ui-oracle.csp-check */
const CSP_CHECK: Check = {
  invariantId: "plover:oracle/csp",
  contract: "No screen breaks the page's Content Security Policy",
  fix: "Declare the source in the app's csp, or load it through plover",
};

/** @hime5 plover.harness.ui-oracle.overflow-check */
const OVERFLOW_CHECK: Check = {
  invariantId: "plover:oracle/overflow",
  contract: "No screen scrolls sideways on a 320px wide screen",
  fix: "Lay the screen out with the layout parts of @r_masseater/plover/ui",
};

/** @hime5 plover.harness.ui-oracle.accessibility-check */
const ACCESSIBILITY_CHECK: Check = {
  invariantId: "plover:oracle/accessibility",
  contract: "Every screen in every state and language passes axe-core wcag22aa",
  fix: "Use the parts of @r_masseater/plover/ui, which carry their labels and roles",
};

/** @hime5 plover.harness.ui-oracle.page-check */
const PAGE_CHECK: Check = {
  invariantId: "plover:oracle/page",
  contract: "Every screen has a title, a description and one h1",
  fix: "Give the route a head in the app's pages",
};

/** @hime5 plover.harness.ui-oracle.live-check */
const LIVE_CHECK: Check = {
  invariantId: "plover:oracle/live",
  contract: "Every screen hydrates, and stops showing aria-busy once its data has loaded or failed",
  fix: "Draw each query with shown, which renders its loading and failed states",
};

/** @hime5 plover.harness.ui-oracle.typed-check */
const TYPED_CHECK: Check = {
  invariantId: "plover:oracle/typed",
  contract: "Every text field keeps what a person types into it",
  fix: "Keep the text of onUpdate in the model and pass it back as value, or leave onUpdate out of Input",
};

/** @hime5 plover.harness.ui-oracle.untranslated-check */
const UNTRANSLATED_CHECK: Check = {
  invariantId: "plover:oracle/untranslated",
  contract: "Every text shown in the x-pseudo locale comes from the app's catalog",
  fix: 'messages.text("greeting", { name })',
};

const isRemoteCall =
  (base: BasePath) =>
  ({ pathname }: URL): boolean =>
    Str.startsWith(apiPath(base))(pathname) || pathname === rpcPath(base);

const held = (): Promise<void> => Promise.resolve();

const failed = (route: Route): Promise<void> =>
  route.fulfill({
    status: UNAVAILABLE,
    contentType: "application/problem+json",
    body: FAILED_BODY,
  });

const erasedIn = (page: Page): Effect.Effect<readonly string[]> =>
  Effect.promise((): Promise<readonly string[]> => page.evaluate(READ_ERASED));

const untouched = (): Effect.Effect<readonly string[]> => Effect.succeed([]);

/** @hime5 plover.harness.ui-oracle.state */
interface StateCheck {
  readonly route: (page: Page, base: BasePath) => Effect.Effect<void>;
  readonly settle: (page: Page) => Effect.Effect<void, string>;
  readonly erased: (page: Page) => Effect.Effect<readonly string[]>;
}

const routedWith =
  (handler: (route: Route) => Promise<void>) =>
  (page: Page, base: BasePath): Effect.Effect<void> =>
    Effect.promise(() => page.route(isRemoteCall(base), handler)).pipe(Effect.asVoid);

const unrouted = (): Effect.Effect<void> => Effect.void;

/** @hime5 plover.harness.ui-oracle.states */
const STATES = {
  ready: { route: unrouted, settle: done, erased: erasedIn },
  loading: { route: routedWith(held), settle: waited(LIVE_WAIT), erased: untouched },
  failed: { route: routedWith(failed), settle: done, erased: untouched },
} satisfies Readonly<Record<string, StateCheck>>;

const seenIn = (
  context: BrowserContext,
  { origin, base }: Place,
  cell: Cell,
): Effect.Effect<Seen> =>
  Effect.gen(function* seen() {
    const { page, errors } = yield* opened(context);
    yield* Effect.promise(() => page.addInitScript(COLLECT_VIOLATIONS)).pipe(
      Effect.andThen(STATES[cell.state].route(page, base)),
    );
    yield* Effect.promise(() =>
      page.goto(urlOf(new URL(base, origin), cell), { waitUntil: "domcontentloaded" }),
    );
    const unsettled = yield* STATES[cell.state]
      .settle(page)
      .pipe(Effect.match({ onFailure: Arr.of, onSuccess: (): readonly string[] => [] }));
    const html = yield* Effect.promise(() => page.content());
    const violations = yield* Effect.promise((): Promise<readonly string[]> =>
      page.evaluate(READ_VIOLATIONS),
    );
    const overflowing = yield* Effect.promise((): Promise<string> => page.evaluate(READ_OVERFLOW));
    const erased = yield* STATES[cell.state].erased(page);
    yield* Effect.promise(() => page.close());
    return { html, errors, violations, overflowing, unsettled, erased };
  });

const labelOf = (cell: Cell): string =>
  `${cell.path}?lang=${cell.lang} [${cell.scheme}, ${cell.state}]`;

const browserFindings = (label: string, seen: Seen): readonly Diagnostic[] => [
  ...pipe(
    seen.unsettled,
    Arr.map((problem) => diagnosticOf(LIVE_CHECK, label)(`${label} ${problem}`)),
  ),
  ...pipe(seen.errors, Arr.map(diagnosticOf(PAGE_ERROR_CHECK, label))),
  ...pipe(seen.violations, Arr.map(diagnosticOf(CSP_CHECK, label))),
  ...pipe(
    [seen.overflowing],
    Arr.filter(Str.isNonEmpty),
    Arr.map((wide) =>
      diagnosticOf(OVERFLOW_CHECK, label)(`${label} is wider than 320px because of ${wide}`),
    ),
  ),
  ...pipe(
    seen.erased,
    Arr.map((field) =>
      diagnosticOf(TYPED_CHECK, label)(`${label} erases the text typed into ${field}`),
    ),
  ),
];

const cellFindings = (
  context: BrowserContext,
  place: Place,
  cell: Cell,
): Effect.Effect<readonly Diagnostic[]> =>
  Effect.gen(function* checked() {
    const label = labelOf(cell);
    const seen = yield* seenIn(context, place, cell);
    const accessibility = yield* accessibilityProblems(label, seen.html);
    const untranslated = pipe(
      [cell.lang],
      Arr.filter((lang) => lang === PSEUDO_LOCALE),
      Arr.flatMap(() => untranslatedIn(label, seen.html)),
    );
    return [
      ...browserFindings(label, seen),
      ...pipe(accessibility, Arr.map(diagnosticOf(ACCESSIBILITY_CHECK, label))),
      ...pipe(checkedPage(label, seen.html).problems, Arr.map(diagnosticOf(PAGE_CHECK, label))),
      ...pipe(untranslated, Arr.map(diagnosticOf(UNTRANSLATED_CHECK, label))),
    ];
  });

type App = AppGraphOf["apps"][number];

/** @hime5 plover.harness.ui-oracle.site */
interface Site {
  readonly app: App;
  readonly staticPages: ReadonlySet<string>;
}

const routesOf = (app: App): readonly string[] =>
  pipe(
    app.routes,
    Arr.map(({ path }) => path),
    Arr.filter((path) => !Str.includes("*")(path)),
  );

const langsOf = ({ app, staticPages }: Site, path: string): readonly string[] => {
  if (isAmong(staticPages)(path)) {
    return [app.defaultLocale];
  }
  return [...app.locales, PSEUDO_LOCALE];
};

const variantsOf =
  (site: Site) =>
  (path: string): readonly Cell[] =>
    pipe(
      langsOf(site, path),
      Arr.flatMap((lang) =>
        pipe(
          site.app.colorSchemes,
          Arr.flatMap((scheme) =>
            pipe(
              Struct.keys(STATES),
              Arr.map((state) => ({ path, lang, scheme, state })),
            ),
          ),
        ),
      ),
    );

const cellsOf =
  (staticPages: ReadonlySet<string>, seed: number) =>
  (app: App): readonly Cell[] =>
    Arr.flatMap(
      visitedPages(routesOf(app), seed)(app.prerendered),
      variantsOf({ app, staticPages }),
    );

const schemeFindings =
  (browser: Browser, run: Run) =>
  ([scheme, cells]: readonly [Scheme, readonly Cell[]]): Effect.Effect<readonly Diagnostic[]> =>
    Effect.acquireUseRelease(
      contextFor(browser, run, scheme),
      (context) =>
        Effect.forEach(cells, (cell) => cellFindings(context, run, cell), {
          concurrency: 1,
        }).pipe(Effect.map(Arr.flatten)),
      (context) => Effect.promise(() => context.close()),
    );

/** @internal */
export const uiFindings = (
  browser: Browser,
  origin: URL,
  context: Readonly<{
    graph: AppGraphOf;
    scenario: Run["scenario"];
    staticPages: ReadonlySet<string>;
  }>,
): Effect.Effect<readonly Diagnostic[]> =>
  Effect.gen(function* ui() {
    const cellsIn = cellsOf(context.staticPages, context.scenario.seed);
    const cells = yield* Random.shuffle(pipe(context.graph.apps, Arr.flatMap(cellsIn)));
    const bySchemes = pipe(
      cells,
      Arr.groupBy(({ scheme }) => scheme),
    );
    const run = { origin, scenario: context.scenario, base: context.graph.base };
    const findings = yield* Effect.forEach(
      pipe(
        ["light", "dark"] as const,
        Arr.filter((scheme) => scheme in bySchemes),
      ),
      (scheme) => schemeFindings(browser, run)([scheme, bySchemes[scheme] ?? []]),
      { concurrency: 1 },
    );
    const commands = yield* Effect.forEach(
      pipe(
        context.graph.apps,
        Arr.map(
          (app) =>
            [app, visitedPages(routesOf(app), context.scenario.seed)(app.prerendered)] as const,
        ),
      ),
      commandFindings(browser, run, context.graph.services),
      { concurrency: 1 },
    );
    return [...Arr.flatten(findings), ...Arr.flatten(commands)];
  }).pipe(Random.withSeed(context.scenario.seed));
