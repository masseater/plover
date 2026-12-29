import { Array as Arr, String as Str, pipe } from "effect";

/** @hime5 plover.source-maps.probe-packages */
const PROBE_PACKAGES = ["plover-worker/src/", "plover-render/src/"];

/** @hime5 plover.source-maps.probe-file */
const PROBE_FILE = "/probe.ts";

/** @internal */
export const isProbeSource = (file: string): boolean =>
  Str.endsWith(PROBE_FILE)(file) &&
  pipe(
    PROBE_PACKAGES,
    Arr.some((name) => Str.includes(name)(file)),
  );
