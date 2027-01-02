import { Option, Schema, pipe } from "effect";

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

const connectionOf = (navigator: Navigator): typeof Connection.Type =>
  pipe(
    Option.liftPredicate(navigator, hasConnection),
    Option.flatMap((nav) => decodeConnection(nav.connection)),
    Option.getOrElse(() => NO_CONNECTION),
  );

const deviceMemoryOf = (navigator: Navigator): Option.Option<number> =>
  pipe(
    Option.liftPredicate(navigator, hasDeviceMemory),
    Option.flatMap((nav) => decodeNumber(nav.deviceMemory)),
  );

/** @hime5 plover-render.browser-telemetry.environment.shown */
type Shown = Readonly<
  Record<"browser.document.url.full", string> &
    Record<"browser.connection.effective_type", string | undefined> &
    Record<"browser.connection.save_data", boolean | undefined> &
    Record<
      "browser.connection.rtt" | "browser.connection.downlink" | "browser.device_memory",
      number | undefined
    > &
    Record<
      | "browser.hardware_concurrency"
      | "browser.screen.width"
      | "browser.screen.height"
      | "browser.viewport.width"
      | "browser.viewport.height",
      number
    >
>;

/** @internal */
export const environmentAttributes = (page: Window): Shown => {
  const { location, navigator, screen } = page;
  const connection = connectionOf(navigator);
  return {
    "browser.document.url.full": location.href,
    "browser.connection.effective_type": connection.effectiveType,
    "browser.connection.rtt": connection.rtt,
    "browser.connection.downlink": connection.downlink,
    "browser.connection.save_data": connection.saveData,
    "browser.device_memory": Option.getOrUndefined(deviceMemoryOf(navigator)),
    "browser.hardware_concurrency": navigator.hardwareConcurrency,
    "browser.screen.width": screen.width,
    "browser.screen.height": screen.height,
    "browser.viewport.width": page.innerWidth,
    "browser.viewport.height": page.innerHeight,
  };
};
