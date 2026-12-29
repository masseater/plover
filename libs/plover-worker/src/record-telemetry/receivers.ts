import { logsPath, reportsPath, tracesPath } from "@r_masseater/plover-model/config/index.ts";
import { browserLogs } from "@r_masseater/workers-otel/workers-tracing/browser-logs";
import { browserSpans } from "@r_masseater/workers-otel/workers-tracing/browser-spans";
import { Layer } from "effect";
import { HttpRouter } from "effect/http";

import { base, service } from "#/remotes/index.ts";

import { browserReports } from "./browser-reports.ts";
import { forward } from "./forward.ts";
import { metricsReceiver } from "./worker-metrics.ts";

const receiveSpans = forward(browserSpans({ service }));

const receiveLogs = forward(browserLogs({ service }));

/**
 * @hime5 plover.receivers.receivers
 * @internal
 */
export const receivers: Layer.Layer<never, never, HttpRouter.HttpRouter> = Layer.mergeAll(
  HttpRouter.add("POST", tracesPath(base), receiveSpans),
  HttpRouter.add("POST", logsPath(base), receiveLogs),
  metricsReceiver,
  browserReports(reportsPath(base)),
);
