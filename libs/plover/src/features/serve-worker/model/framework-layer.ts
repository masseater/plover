import { Layer } from "effect";

import { rpcLayer } from "./rpc-layer.ts";
import { telemetryLayer } from "./telemetry.ts";

/** @internal */
export const frameworkLayer = Layer.mergeAll(rpcLayer, telemetryLayer);
