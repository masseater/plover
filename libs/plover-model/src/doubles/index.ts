import { Layer } from "effect";

import { AddLive, Add } from "./add.double.ts";
import { Catalog, CatalogLive } from "./catalog.double.ts";
import { Drip, DripLive } from "./drip.double.ts";
import { Feed, FeedLive } from "./feed.double.ts";
import { FireLive, Fire } from "./fire.double.ts";
import { Greeting, GreetingLive } from "./greeting.double.ts";
import { Live, LiveLive } from "./live.double.ts";
import { Probe, ProbeLive } from "./probe.double.ts";
import { Watch, WatchLive } from "./watch.double.ts";

/**
 * @hime5 plover.doubles.services
 * @stability experimental
 */
export const services = [Probe, Live, Add, Watch, Fire, Greeting, Catalog, Feed, Drip];

/** @hime5 plover.doubles.base */
export const base = "/";

/** @hime5 plover.doubles.service */
export const service = "plover-test";

/**
 * @hime5 plover.doubles.dev-telemetry
 * @internal
 */
export const devTelemetry: readonly string[] = [];

/**
 * @hime5 plover.doubles.implementations
 * @stability experimental
 */
export const implementations = Layer.mergeAll(
  ProbeLive,
  LiveLive,
  AddLive,
  WatchLive,
  FireLive,
  GreetingLive,
  CatalogLive,
  FeedLive,
  DripLive,
);

declare module "../app-definition/register.ts" {
  interface Register {
    readonly remote:
      | typeof Probe
      | typeof Live
      | typeof Add
      | typeof Watch
      | typeof Fire
      | typeof Greeting
      | typeof Catalog
      | typeof Feed
      | typeof Drip;
    readonly server: typeof implementations;
  }
}

export { Add } from "./add.double.ts";
export { Catalog } from "./catalog.double.ts";
export { Drip } from "./drip.double.ts";
export { Feed, LAST_PAGE } from "./feed.double.ts";
export { Fire, fired } from "./fire.double.ts";
export { Greeting } from "./greeting.double.ts";
export { LIVE, Live } from "./live.double.ts";
export { Probe, REJECTION, SECRET } from "./probe.double.ts";
export { WATCHED, Watch } from "./watch.double.ts";
export { Greeter } from "./greeter.double.ts";
export { ONE, THREE, TWO } from "./numbers.double.ts";
