import { probeHeader, probeMeta as probeMetaOf } from "@r_masseater/plover/sourcemaps";
import { Array as Arr, Config, Effect, Redacted, Schema, String as Str, pipe } from "effect";
import type { Scope } from "effect";
import { Command } from "effect/cli";
import { chromium, devices, webkit } from "playwright-core";
import type { Browser, BrowserContextOptions, BrowserType, LaunchOptions } from "playwright-core";

/** @hime5 plover-todo.probe-production.logs-sent */
const LOGS_SENT = "_otlp/v1/logs";

/** @hime5 plover-todo.probe-production.sent-milliseconds */
const SENT_MILLISECONDS = 10_000;

/** @hime5 plover-todo.probe-production.hidden */
const HIDDEN = `
Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true });
document.dispatchEvent(new Event("visibilitychange"));
`;

/** @hime5 plover-todo.probe-production.targets */
const TARGETS: readonly string[] = [
  "https://med-db.masseater.dev/_plover/probe",
  "https://masseater.dev/mosaic/_plover/probe",
];

/** @hime5 plover-todo.probe-production.engine */
interface Engine {
  readonly type: BrowserType;
  readonly launch: LaunchOptions;
  readonly device: BrowserContextOptions;
}

const ENGINES: readonly Engine[] = [
  { type: chromium, launch: { channel: "chrome" }, device: {} },
  { type: webkit, launch: {}, device: devices["iPhone 15"] },
];

const launched = ({ type, launch }: Engine): Effect.Effect<Browser, never, Scope.Scope> =>
  Effect.acquireRelease(
    Effect.promise(() => type.launch(launch)),
    (browser) => Effect.promise(() => browser.close()),
  );

const isLogs = Str.endsWith(LOGS_SENT);

const taggedError = Schema.TaggedError;

export class NotProbe extends taggedError<NotProbe, { readonly brand: unique symbol }>()(
  "NotProbe",
  {
    url: Schema.String,
  },
) {}

/** @hime5 plover-todo.probe-production.probe-meta */
const probeMeta = `meta[name="${probeMetaOf()}"]`;

/** @hime5 plover-todo.probe-production.none */
const NONE = 0;

const isShown = (metas: number): boolean => metas > NONE;

const probed =
  (browser: Browser, device: BrowserContextOptions, secret: string) =>
  (url: string): Effect.Effect<void, NotProbe> =>
    Effect.acquireUseRelease(
      Effect.promise(() =>
        browser.newContext({ ...device, extraHTTPHeaders: { [probeHeader()]: secret } }),
      ),
      (context) =>
        Effect.gen(function* page() {
          const opened = yield* Effect.promise(() => context.newPage());
          yield* Effect.promise(() => opened.goto(url, { waitUntil: "networkidle" }));
          yield* Effect.promise(() => opened.locator(probeMeta).count()).pipe(
            Effect.filterOrFail(isShown, () => NotProbe.make({ url })),
          );
          yield* Effect.promise(() =>
            Promise.all([
              opened.waitForResponse((response) => isLogs(response.url()), {
                timeout: SENT_MILLISECONDS,
              }),
              opened.evaluate(HIDDEN),
            ]),
          );
          yield* Effect.logInfo("probed", url);
        }),
      (context) => Effect.promise(() => context.close()),
    );

/**
 * @hime5 plover-todo.probe-production.command
 * @internal
 */
export const command = Command.make(
  "probe-production",
  {},
  Effect.fn(function* probe() {
    const secret = yield* Config.Redacted("PLOVER_PROBE_SECRET");
    const inEngine = (engine: Engine): Effect.Effect<void, NotProbe> =>
      launched(engine).pipe(
        Effect.flatMap((browser) =>
          Effect.forEach(TARGETS, probed(browser, engine.device, Redacted.value(secret)), {
            concurrency: 1,
            discard: true,
          }),
        ),
        Effect.scoped,
      );
    yield* pipe(ENGINES, Arr.map(inEngine), Effect.all, Effect.asVoid);
  }),
);
