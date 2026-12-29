import { probeHeader } from "@r_masseater/plover/sourcemaps";
import { Array as Arr, Config, Effect, Redacted, Schema, pipe } from "effect";
import { Command } from "effect/cli";
import { chromium, devices, webkit } from "playwright-core";
import type { Browser, BrowserContextOptions, BrowserType, LaunchOptions } from "playwright-core";

import { probeSteps, launched, walked } from "#/browser-walk/index.ts";

/** @hime5 production-probe.probe-production.time-limit */
const TIME_LIMIT = "30 seconds";

/** @hime5 production-probe.probe-production.sites */
const SITES: readonly string[] = ["https://med-db.masseater.dev/", "https://masseater.dev/mosaic/"];

/** @hime5 production-probe.probe-production.engine */
interface Engine {
  readonly type: BrowserType;
  readonly launch: LaunchOptions;
  readonly device: BrowserContextOptions;
}

const ENGINES: readonly Engine[] = [
  { type: chromium, launch: { channel: "chrome" }, device: {} },
  { type: webkit, launch: {}, device: devices["iPhone 15"] },
];

const taggedError = Schema.TaggedError;

export class ProbeLost extends taggedError<ProbeLost, { readonly brand: unique symbol }>()(
  "ProbeLost",
  {
    site: Schema.String,
    engine: Schema.String,
  },
) {}

const probed =
  (browser: Browser, device: BrowserContextOptions, secret: string) =>
  (site: string): Effect.Effect<void, ProbeLost> => {
    const engine = browser.browserType().name();
    return walked(browser, (path) => new URL(path, site).href, {
      steps: probeSteps(),
      context: { ...device, extraHTTPHeaders: { [probeHeader()]: secret } },
    }).pipe(
      Effect.scoped,
      Effect.timeoutOrElse({
        duration: TIME_LIMIT,
        orElse: () => Effect.fail(ProbeLost.make({ site, engine })),
      }),
      Effect.andThen(Effect.logInfo("probed", site, engine)),
    );
  };

/**
 * @hime5 production-probe.probe-production.command
 * @internal
 */
export const command = Command.make(
  "probe-production",
  {},
  Effect.fn(function* probe() {
    const secret = yield* Config.Redacted("PLOVER_PROBE_SECRET");
    const inEngine = ({ type, launch, device }: Engine): Effect.Effect<void, ProbeLost> =>
      launched(type, launch).pipe(
        Effect.flatMap((browser) =>
          Effect.forEach(SITES, probed(browser, device, Redacted.value(secret)), {
            concurrency: 1,
            discard: true,
          }),
        ),
        Effect.scoped,
      );
    yield* pipe(ENGINES, Arr.map(inEngine), Effect.all, Effect.asVoid);
  }),
);
