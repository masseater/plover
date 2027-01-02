import { liveMarker } from "@r_masseater/plover/harness";
import { probeMeta, suppressedBody } from "@r_masseater/plover/sourcemaps";
import { Array as Arr, Effect, Match, Option, Predicate, String as Str } from "effect";
import type { Scope } from "effect";
import { chromium, firefox, webkit } from "playwright-core";
import type {
  Browser,
  BrowserContextOptions,
  BrowserType,
  LaunchOptions,
  Page,
  Request,
  Response,
  Route,
} from "playwright-core";

/** @hime5 production-probe.browser-walk.logs-sent */
const LOGS_SENT = "_otlp/v1/logs";

/** @hime5 production-probe.browser-walk.hidden */
const HIDDEN = `
Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true });
document.dispatchEvent(new Event("visibilitychange"));
`;

/** @hime5 production-probe.browser-walk.answer */
export interface Answer {
  readonly status: number;
  readonly body: string;
}

/** @hime5 production-probe.browser-walk.outcome */
export type Outcome = (page: Page) => Effect.Effect<void>;

/** @hime5 production-probe.browser-walk.step */
export type Step =
  | {
      readonly kind: "open";
      readonly path: string;
      readonly shown: Outcome;
      readonly outcomes: readonly Outcome[];
    }
  | { readonly kind: "click"; readonly selector: string; readonly outcomes: readonly Outcome[] }
  | { readonly kind: "answer"; readonly pattern: string; readonly answers: readonly Answer[] }
  | { readonly kind: "rewrite"; readonly pattern: string; readonly body: string }
  | { readonly kind: "leave"; readonly outcomes: readonly Outcome[] };

const live: Outcome = (page) =>
  Effect.promise(() =>
    page.waitForSelector(`html[${liveMarker()}]`, { state: "attached", timeout: 0 }),
  );

export const thrown: Outcome = (page) =>
  Effect.promise(() => page.waitForEvent("pageerror", { timeout: 0 }));

/** @hime5 production-probe.browser-walk.single */
const SINGLE = 1;

export const answered =
  (suffix: string, count = SINGLE): Outcome =>
  (page) =>
    Effect.callback((resume) => {
      const seen = { count: 0 };
      const onSettled = (request: Request): void => {
        const isAsked = Str.endsWith(suffix)(new URL(request.url()).pathname);
        if (isAsked && Predicate.isNotNull(request.existingResponse())) {
          seen.count += 1;
          if (seen.count === count) {
            resume(Effect.void);
          }
        }
      };
      page.on("requestfinished", onSettled);
      page.on("requestfailed", onSettled);
      return Effect.sync(() => {
        page.off("requestfinished", onSettled);
        page.off("requestfailed", onSettled);
      });
    });

export const respondedWith =
  (suffix: string, status: number): Outcome =>
  (page) =>
    Effect.promise(() =>
      page.waitForResponse(
        (response) =>
          Str.endsWith(suffix)(new URL(response.url()).pathname) && response.status() === status,
        { timeout: 0 },
      ),
    );

export const logged =
  (text: string): Outcome =>
  (page) =>
    Effect.promise(() =>
      page.waitForResponse(
        (response) =>
          Str.endsWith(LOGS_SENT)(response.url()) &&
          Str.includes(text)(response.request().postData() ?? ""),
        { timeout: 0 },
      ),
    );

/** @hime5 production-probe.browser-walk.summarized */
export const summarized: Outcome = logged(suppressedBody());

export const open = (path: string, ...outcomes: readonly Outcome[]): Step => ({
  kind: "open",
  path,
  shown: live,
  outcomes,
});

export const click = (selector: string, ...outcomes: readonly Outcome[]): Step => ({
  kind: "click",
  selector,
  outcomes,
});

export const leave = (...outcomes: readonly Outcome[]): Step => ({ kind: "leave", outcomes });

/** @hime5 production-probe.browser-walk.probe-path */
const PROBE_PATH = "_plover/probe";

/** @hime5 production-probe.browser-walk.probe-defect */
const PROBE_DEFECT = 500;

const probeShown: Outcome = (page) =>
  Effect.promise(() =>
    page.waitForSelector(`meta[name="${probeMeta()}"]`, { state: "attached", timeout: 0 }),
  );

/** @hime5 production-probe.browser-walk.probe */
const PROBE: readonly Step[] = [
  {
    kind: "open",
    path: PROBE_PATH,
    shown: probeShown,
    outcomes: [thrown, respondedWith(PROBE_PATH, PROBE_DEFECT), logged("TypeError")],
  },
  leave(),
];

export const probeSteps = (): readonly Step[] => PROBE;

export const once = (selector: string, ...outcomes: readonly Outcome[]): readonly Step[] => [
  open("failures"),
  click(selector, ...outcomes),
];

/** @hime5 production-probe.browser-walk.unanswered */
const UNANSWERED: Answer = { status: 404, body: "" };

const answering = (answers: readonly Answer[]): ((route: Route) => Promise<void>) => {
  const sent = { count: 0 };
  return (route) => {
    const next = Arr.get(answers, sent.count);
    sent.count += 1;
    return route.fulfill(Option.getOrElse(next, () => UNANSWERED));
  };
};

const reached = (
  page: Page,
  act: Effect.Effect<void>,
  outcomes: readonly Outcome[],
): Effect.Effect<void> =>
  Effect.all(
    [
      act,
      Effect.forEach(outcomes, (outcome) => outcome(page), {
        concurrency: "unbounded",
        discard: true,
      }),
    ],
    { concurrency: "unbounded", discard: true },
  );

const opened = (page: Page, url: string): Effect.Effect<Response | null> =>
  Effect.promise(() => page.goto(url, { waitUntil: "commit" }));

const opening =
  (page: Page, url: (path: string) => string) =>
  ({ path, shown, outcomes }: Extract<Step, { readonly kind: "open" }>): Effect.Effect<void> => {
    const address = url(path);
    return reached(page, Effect.andThen(opened(page, address), shown(page)), outcomes);
  };

const taken =
  (page: Page, url: (path: string) => string) =>
  (step: Step): Effect.Effect<void> =>
    Match.value(step).pipe(
      Match.discriminatorsExhaustive("kind")({
        open: opening(page, url),
        click: ({ selector, outcomes }) =>
          reached(
            page,
            Effect.promise(() => page.click(selector)),
            outcomes,
          ),
        answer: ({ pattern, answers }) =>
          Effect.promise(() => page.route(pattern, answering(answers))),
        rewrite: ({ pattern, body }) =>
          Effect.promise(() => page.route(pattern, (route) => route.continue({ postData: body }))),
        leave: ({ outcomes }) =>
          reached(
            page,
            Effect.promise(() => page.evaluate(HIDDEN)),
            outcomes,
          ),
      }),
    );

/** @hime5 production-probe.browser-walk.walk */
export interface Walk {
  readonly steps: readonly Step[];
  readonly context?: BrowserContextOptions;
}

export const walked = (
  browser: Browser,
  url: (path: string) => string,
  { steps, context = {} }: Walk,
): Effect.Effect<void, never, Scope.Scope> =>
  Effect.acquireRelease(
    Effect.promise(() => browser.newContext(context)),
    (created) => Effect.promise(() => created.close()),
  ).pipe(
    Effect.flatMap((created) => Effect.promise(() => created.newPage())),
    Effect.flatMap((page) =>
      Effect.forEach(steps, taken(page, url), { concurrency: 1, discard: true }),
    ),
  );

const launched = (
  type: BrowserType,
  options: LaunchOptions,
): Effect.Effect<Browser, never, Scope.Scope> =>
  Effect.acquireRelease(
    Effect.promise(() => type.launch(options)),
    (browser) => Effect.promise(() => browser.close()),
  );

/** @hime5 production-probe.browser-walk.in-chrome */
export const inChrome = launched(chromium, { channel: "chrome" });

/** @hime5 production-probe.browser-walk.in-firefox */
export const inFirefox = launched(firefox, {});

/** @hime5 production-probe.browser-walk.in-webkit */
export const inWebkit = launched(webkit, {});
