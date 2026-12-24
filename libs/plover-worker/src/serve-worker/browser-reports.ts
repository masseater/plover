import { unsampled } from "@r_masseater/plover-model/unsampled.ts";
import type { Layer } from "effect";
import { Effect, Schema } from "effect";
import { HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http";

/** @hime5 plover.browser-reports.no-content */
const NO_CONTENT = 204;

/** @hime5 plover.browser-reports.bad-request */
const BAD_REQUEST = 400;

/** @hime5 plover.browser-reports.report */
const Report = Schema.Struct({
  type: Schema.String,
  url: Schema.String,
  body: Schema.optional(Schema.Unknown),
});

/** @hime5 plover.browser-reports.max-reports */
const MAX_REPORTS = 256;

const decodeReports = Schema.decodeUnknownEffect(
  Schema.ArrayEnsure(Report).check(Schema.isMaxLength(MAX_REPORTS)),
);

const logged = ({ type, url, body }: typeof Report.Type): Effect.Effect<void> =>
  Effect.logWarning("browser.report").pipe(Effect.annotateLogs({ type, url, body }), unsampled);

/** @hime5 plover.browser-reports.receive */
const receive: Effect.Effect<
  HttpServerResponse.HttpServerResponse,
  never,
  HttpServerRequest.HttpServerRequest
> = HttpServerRequest.HttpServerRequest.pipe(
  Effect.flatMap((request) => request.json),
  Effect.flatMap(decodeReports),
  Effect.flatMap((reports) => Effect.forEach(reports, logged, { concurrency: 1, discard: true })),
  Effect.as(HttpServerResponse.empty({ status: NO_CONTENT })),
  Effect.orElseSucceed(() => HttpServerResponse.empty({ status: BAD_REQUEST })),
);

/** @internal */
export const browserReports = (
  path: `/${string}`,
): Layer.Layer<never, never, HttpRouter.HttpRouter> => HttpRouter.add("POST", path, receive);
