import type { AppGraphOf } from "@r_masseater/plover-model/app-graph.ts";
import { PSEUDO_LOCALE } from "@r_masseater/plover-model/i18n/index.ts";
import { LIVE_MARKER } from "@r_masseater/plover-ui/live-marker.ts";
import { Array as Arr, Effect, Random, String as Str, Struct, pipe } from "effect";
import type { Browser, BrowserContext, Page, Route } from "playwright-core";

import type { Check, Diagnostic } from "#/build-error/index.ts";
import { diagnosticOf } from "#/build-error/index.ts";
import { accessibilityProblems, checkedPage, untranslatedIn } from "#/prerender-pages/index.ts";
import { visitedPages } from "#/sample-pages.ts";

import type { Scenario } from "./seeded-runtime.ts";

type Scheme = AppGraphOf["apps"][number]["colorSchemes"][number];

/** @hime5 plover.harness.ui-oracle.cell */
interface Cell {
  readonly path: string;
  readonly lang: string;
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

/** @hime5 plover.harness.ui-oracle.narrowest */
const NARROWEST = { width: 320, height: 720 };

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

/** @hime5 plover.harness.ui-oracle.root-base */
const ROOT_BASE = "/";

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
  contract: "Every screen in every state, language and color scheme passes axe-core wcag22aa",
  fix: "Use the parts of @r_masseater/plover/ui, which carry their labels and contrast",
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

const isRemoteCall = (url: URL): boolean =>
  pipe(url.pathname, Str.includes("/_api/")) || pipe(url.pathname, Str.endsWith("/_rpc"));

const held = (): Promise<void> => Promise.resolve();

const failed = (route: Route): Promise<void> =>
  route.fulfill({
    status: UNAVAILABLE,
    contentType: "application/problem+json",
    body: FAILED_BODY,
  });

/** @hime5 plover.harness.ui-oracle.wait */
interface Wait {
  readonly until: (page: Page) => Promise<unknown>;
  readonly problem: string;
}

/** @hime5 plover.harness.ui-oracle.live-wait */
const LIVE_WAIT: Wait = {
  until: (page) => page.waitForSelector(`html[${LIVE_MARKER}]`, { state: "attached" }),
  problem: "never finished hydrating",
};

/** @hime5 plover.harness.ui-oracle.busy-wait */
const BUSY_WAIT: Wait = {
  until: (page) => page.waitForSelector('[aria-busy="true"]', { state: "detached" }),
  problem: "still shows aria-busy",
};

const waited =
  (wait: Wait) =>
  (page: Page): Effect.Effect<void, string> =>
    Effect.tryPromise({
      try: () => wait.until(page),
      catch: () => wait.problem,
    }).pipe(Effect.asVoid);

const done = (page: Page): Effect.Effect<void, string> =>
  waited(LIVE_WAIT)(page).pipe(Effect.andThen(waited(BUSY_WAIT)(page)));

const erasedIn = (page: Page): Effect.Effect<readonly string[]> =>
  Effect.promise((): Promise<readonly string[]> => page.evaluate(READ_ERASED));

const untouched = (): Effect.Effect<readonly string[]> => Effect.succeed([]);

/** @hime5 plover.harness.ui-oracle.state */
interface StateCheck {
  readonly route: (page: Page) => Effect.Effect<void>;
  readonly settle: (page: Page) => Effect.Effect<void, string>;
  readonly erased: (page: Page) => Effect.Effect<readonly string[]>;
}

const routedWith =
  (handler: (route: Route) => Promise<void>) =>
  (page: Page): Effect.Effect<void> =>
    Effect.promise(() => page.route(isRemoteCall, handler)).pipe(Effect.asVoid);

const unrouted = (): Effect.Effect<void> => Effect.void;

/** @hime5 plover.harness.ui-oracle.states */
const STATES = {
  ready: { route: unrouted, settle: done, erased: erasedIn },
  loading: { route: routedWith(held), settle: waited(LIVE_WAIT), erased: untouched },
  failed: { route: routedWith(failed), settle: done, erased: untouched },
} satisfies Readonly<Record<string, StateCheck>>;

const urlOf = (site: URL, cell: Cell): string => {
  const url = new URL(pipe(cell.path, Str.slice(ROOT_BASE.length)), site);
  url.searchParams.set("lang", cell.lang);
  return url.href;
};

const opened = (
  context: BrowserContext,
): Effect.Effect<Readonly<{ page: Page; errors: string[] }>> =>
  Effect.promise(() => context.newPage()).pipe(
    Effect.map((page) => {
      const errors: string[] = [];
      page.on("pageerror", (error) => {
        errors.push(error.message);
      });
      return { page, errors };
    }),
  );

const seenIn = (context: BrowserContext, origin: URL, cell: Cell): Effect.Effect<Seen> =>
  Effect.gen(function* seen() {
    const { page, errors } = yield* opened(context);
    yield* Effect.promise(() => page.addInitScript(COLLECT_VIOLATIONS)).pipe(
      Effect.andThen(STATES[cell.state].route(page)),
    );
    yield* Effect.promise(() => page.goto(urlOf(origin, cell), { waitUntil: "domcontentloaded" }));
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
  origin: URL,
  cell: Cell,
): Effect.Effect<readonly Diagnostic[]> =>
  Effect.gen(function* checked() {
    const label = labelOf(cell);
    const seen = yield* seenIn(context, origin, cell);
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
  if (staticPages.has(path)) {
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

const underBase =
  (base: string) =>
  (url: URL): boolean =>
    base !== ROOT_BASE && pipe(url.pathname, Str.startsWith(base));

const servedFromRoot =
  (base: string) =>
  (route: Route): Promise<void> => {
    const url = new URL(route.request().url());
    url.pathname = `/${pipe(url.pathname, Str.slice(base.length))}`;
    return route.continue({ url: url.href });
  };

/** @hime5 plover.harness.ui-oracle.run */
type Run = Readonly<{ scenario: Scenario; base: string }>;

const contextFor = (
  browser: Browser,
  { scenario, base }: Run,
  scheme: Scheme,
): Effect.Effect<BrowserContext> =>
  Effect.gen(function* context() {
    const made = yield* Effect.promise(() =>
      browser.newContext({
        colorScheme: scheme,
        viewport: NARROWEST,
        timezoneId: scenario.timeZone,
      }),
    );
    yield* Effect.promise(() => made.route(underBase(base), servedFromRoot(base)));
    yield* Effect.promise(() => made.clock.install({ time: scenario.instant }));
    yield* Effect.promise(() => made.clock.resume());
    return made;
  });

const schemeFindings =
  (browser: Browser, origin: URL, run: Run) =>
  ([scheme, cells]: readonly [Scheme, readonly Cell[]]): Effect.Effect<readonly Diagnostic[]> =>
    Effect.acquireUseRelease(
      contextFor(browser, run, scheme),
      (context) =>
        Effect.forEach(cells, (cell) => cellFindings(context, new URL(run.base, origin), cell), {
          concurrency: 1,
        }).pipe(Effect.map(Arr.flatten)),
      (context) => Effect.promise(() => context.close()),
    );

/** @internal */
export const uiFindings = (
  browser: Browser,
  origin: URL,
  context: Readonly<{ graph: AppGraphOf; scenario: Scenario; staticPages: ReadonlySet<string> }>,
): Effect.Effect<readonly Diagnostic[]> =>
  Effect.gen(function* ui() {
    const cellsIn = cellsOf(context.staticPages, context.scenario.seed);
    const cells = yield* Random.shuffle(pipe(context.graph.apps, Arr.flatMap(cellsIn)));
    const bySchemes = pipe(
      cells,
      Arr.groupBy(({ scheme }) => scheme),
    );
    const findings = yield* Effect.forEach(
      pipe(
        ["light", "dark"] as const,
        Arr.filter((scheme) => scheme in bySchemes),
      ),
      (scheme) =>
        schemeFindings(browser, origin, {
          scenario: context.scenario,
          base: context.graph.base,
        })([scheme, bySchemes[scheme] ?? []]),
      { concurrency: 1 },
    );
    return Arr.flatten(findings);
  }).pipe(Random.withSeed(context.scenario.seed));
