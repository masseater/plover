import { unsampled } from "@r_masseater/plover-model/unsampled";
import type { Layer } from "effect";
import { Array as Arr, ByteSize, Effect, Schema, pipe } from "effect";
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

/** @hime5 plover.browser-reports.max-body */
const MAX_BODY = ByteSize.fromInputUnsafe("64 KiB");

const decodeReports = Schema.decodeUnknownEffect(
  Schema.ArrayEnsure(Report).check(Schema.isMaxLength(MAX_REPORTS)),
);

const logged = ({ type, url, body }: typeof Report.Type): Effect.Effect<void> =>
  Effect.logWarning("browser.report").pipe(Effect.annotateLogs({ type, url, body }), unsampled);

const isOfSite =
  ({ originalUrl }: HttpServerRequest.HttpServerRequest) =>
  ({ url }: typeof Report.Type): boolean =>
    URL.canParse(url) && new URL(url).host === new URL(originalUrl, url).host;

const reportsIn = Effect.fnUntraced(function* reports(
  request: HttpServerRequest.HttpServerRequest,
) {
  const body = yield* request.json;
  const decoded = yield* decodeReports(body);
  if (!pipe(decoded, Arr.every(isOfSite(request)))) {
    return yield* Effect.fail("a report names a page of another site");
  }
  return decoded;
});

const refusalLogged = (reason: Effect.Error<ReturnType<typeof reportsIn>>): Effect.Effect<void> =>
  Effect.logDebug("browser.report.refused", reason);

/** @hime5 plover.browser-reports.receive */
const receive: Effect.Effect<
  HttpServerResponse.HttpServerResponse,
  never,
  HttpServerRequest.HttpServerRequest
> = HttpServerRequest.HttpServerRequest.pipe(
  Effect.flatMap(reportsIn),
  Effect.provideService(HttpServerRequest.MaxBodySize, MAX_BODY),
  Effect.flatMap((reports) => Effect.forEach(reports, logged, { concurrency: 1, discard: true })),
  Effect.as(HttpServerResponse.empty({ status: NO_CONTENT })),
  Effect.tapError(refusalLogged),
  Effect.orElseSucceed(() => HttpServerResponse.empty({ status: BAD_REQUEST })),
);

/** @internal */
export const browserReports = (
  path: `/${string}`,
): Layer.Layer<never, never, HttpRouter.HttpRouter> => HttpRouter.add("POST", path, receive);
