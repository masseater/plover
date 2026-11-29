import { Layer } from "effect";

import { AddLive, Add } from "./add.double.ts";
import { FireLive, Fire } from "./fire.double.ts";
import { Greeting, GreetingLive } from "./greeting.double.ts";
import { Live, LiveLive } from "./live.double.ts";
import { Probe, ProbeLive } from "./probe.double.ts";
import { Watch, WatchLive } from "./watch.double.ts";

/** @stability experimental */
export const services = [Probe, Live, Add, Watch, Fire, Greeting];

export const base = "/";

export const service = "plover-test";

/** @stability experimental */
export const implementations = Layer.mergeAll(
  ProbeLive,
  LiveLive,
  AddLive,
  WatchLive,
  FireLive,
  GreetingLive,
);

declare module "../model/register.ts" {
  interface Register {
    readonly remote:
      | typeof Probe
      | typeof Live
      | typeof Add
      | typeof Watch
      | typeof Fire
      | typeof Greeting;
    readonly server: typeof implementations;
  }
}

export { Add } from "./add.double.ts";
export { Fire, fired } from "./fire.double.ts";
export { Greeting } from "./greeting.double.ts";
export { LIVE, Live } from "./live.double.ts";
export { Probe, REJECTION, SECRET } from "./probe.double.ts";
export { WATCHED, Watch } from "./watch.double.ts";
export { Greeter } from "./greeter.double.ts";
