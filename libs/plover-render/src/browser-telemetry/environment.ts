import { Option, Schema, pipe } from "effect";

import type { Attributes } from "./log-record.ts";

/** @hime5 plover.environment.connection */
const Connection = Schema.Struct({
  effectiveType: Schema.optional(Schema.String),
  rtt: Schema.optional(Schema.Finite),
  downlink: Schema.optional(Schema.Finite),
  saveData: Schema.optional(Schema.Boolean),
});

const decodeConnection = Schema.decodeUnknownOption(Connection);

const decodeNumber = Schema.decodeUnknownOption(Schema.Finite);

/** @hime5 plover.environment.no-connection */
const NO_CONNECTION: typeof Connection.Type = {};

const hasConnection = (nav: Navigator): nav is Navigator & Record<"connection", unknown> =>
  "connection" in nav;

const hasDeviceMemory = (nav: Navigator): nav is Navigator & Record<"deviceMemory", unknown> =>
  "deviceMemory" in nav;

const connectionOf = (): typeof Connection.Type =>
  pipe(
    Option.liftPredicate(navigator, hasConnection),
    Option.flatMap((nav) => decodeConnection(nav.connection)),
    Option.getOrElse(() => NO_CONNECTION),
  );

const deviceMemoryOf = (): Option.Option<number> =>
  pipe(
    Option.liftPredicate(navigator, hasDeviceMemory),
    Option.flatMap((nav) => decodeNumber(nav.deviceMemory)),
  );

/** @internal */
export const environmentAttributes = (): Attributes => {
  const connection = connectionOf();
  return {
    "browser.document.url.full": location.href,
    "browser.connection.effective_type": connection.effectiveType,
    "browser.connection.rtt": connection.rtt,
    "browser.connection.downlink": connection.downlink,
    "browser.connection.save_data": connection.saveData,
    "browser.device_memory": Option.getOrUndefined(deviceMemoryOf()),
    "browser.hardware_concurrency": navigator.hardwareConcurrency,
    "browser.screen.width": screen.width,
    "browser.screen.height": screen.height,
    "browser.viewport.width": globalThis.innerWidth,
    "browser.viewport.height": globalThis.innerHeight,
  };
};
