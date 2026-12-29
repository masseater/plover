import { probeHeader } from "@r_masseater/plover/sourcemaps";
import { Array as Arr, Cause, Config, Effect, Redacted, Schema } from "effect";
import { Command } from "effect/cli";
import { devices } from "playwright-core";
import type { Browser, BrowserContextOptions } from "playwright-core";

import { inChrome, inWebkit, probeSteps, walked } from "#/browser-walk/index.ts";

/** @hime5 production-probe.probe-production.time-limit */
const TIME_LIMIT = "30 seconds";

/** @hime5 production-probe.probe-production.sites */
const SITES: readonly string[] = ["https://med-db.masseater.dev/", "https://masseater.dev/mosaic/"];

/** @hime5 production-probe.probe-production.engine */
interface Engine {
  readonly name: string;
  readonly opened: typeof inChrome;
  readonly device: BrowserContextOptions;
}

const ENGINES: readonly Engine[] = [
  { name: "chrome", opened: inChrome, device: {} },
  { name: "webkit", opened: inWebkit, device: devices["iPhone 15"] },
];

const taggedError = Schema.TaggedError;

export class ProbesLost extends taggedError<ProbesLost, { readonly brand: unique symbol }>()(
  "ProbesLost",
  { message: Schema.String },
) {}

/** @hime5 production-probe.probe-production.probe */
interface Probe {
  readonly secret: string;
  readonly sites: readonly string[];
}

const probed =
  (browser: Browser, { name, device }: Engine, secret: string) =>
  (site: string): Effect.Effect<void, string> =>
    walked(browser, (path) => new URL(path, site).href, {
      steps: probeSteps(),
      context: { ...device, extraHTTPHeaders: { [probeHeader()]: secret } },
    }).pipe(
      Effect.scoped,
      Effect.timeout(TIME_LIMIT),
      Effect.catchCause((cause) => Effect.fail(`${site} in ${name}: ${Cause.pretty(cause)}`)),
      Effect.andThen(Effect.logInfo("probed", site, name)),
    );

const lostIn =
  ({ secret, sites }: Probe) =>
  (engine: Engine): Effect.Effect<readonly string[]> =>
    engine.opened.pipe(
      Effect.flatMap((browser) =>
        Effect.partition(sites, probed(browser, engine, secret), { concurrency: 1 }),
      ),
      Effect.map(([, lost]) => lost),
      Effect.scoped,
      Effect.catchCause((cause) =>
        Effect.succeed([`${engine.name} did not run: ${Cause.pretty(cause)}`]),
      ),
    );

/** @internal */
export const probeAll = (
  engines: readonly Engine[],
  probe: Probe,
): Effect.Effect<void, ProbesLost> =>
  Effect.forEach(engines, lostIn(probe), { concurrency: 1 }).pipe(
    Effect.map(Arr.flatten),
    Effect.filterOrFail(Arr.isReadonlyArrayEmpty, (lost) =>
      ProbesLost.make({ message: Arr.join(lost, "\n") }),
    ),
    Effect.asVoid,
  );

/**
 * @hime5 production-probe.probe-production.command
 * @internal
 */
export const command = Command.make(
  "probe-production",
  {},
  Effect.fn(function* probe() {
    const secret = yield* Config.Redacted("PLOVER_PROBE_SECRET");
    yield* probeAll(ENGINES, { secret: Redacted.value(secret), sites: SITES });
  }),
);
