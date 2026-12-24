import { Credentials, formatHeaders } from "@distilled.cloud/cloudflare/Credentials";
import { DateTime, Effect, Schema } from "effect";
import { HttpClient, HttpClientRequest, HttpClientResponse } from "effect/http";

import type { TimeRange } from "#/window/index.ts";

/** @hime5 cloudflare-logs.trace-timeline.sql.answer */
const Answer = Schema.Struct({
  result: Schema.Struct({ data: Schema.Array(Schema.Unknown) }),
});

/**
 * @hime5 cloudflare-logs.trace-timeline.sql.window
 * @internal
 */
export interface Window {
  readonly accountId: string;
  readonly range: TimeRange;
}

const isoOf = (ms: number): string => DateTime.formatIso(DateTime.makeUnsafe(ms));

/** @internal */
export const querySql = Effect.fn(function* querySql<Row extends Schema.Top>(
  { accountId, range }: Window,
  query: string,
  row: Row,
) {
  const credentials = yield* yield* Credentials;
  const request = HttpClientRequest.post(
    `${credentials.apiBaseUrl}/accounts/${accountId}/analytics/sql`,
  ).pipe(
    HttpClientRequest.setHeaders(formatHeaders(credentials)),
    HttpClientRequest.bodyJsonUnsafe({
      query,
      time_range: {
        start: isoOf(range.from),
        end: isoOf(range.to),
      },
    }),
  );
  const response = yield* HttpClient.execute(request);
  const { result } = yield* HttpClientResponse.filterStatusOk(response).pipe(
    Effect.flatMap(HttpClientResponse.schemaBodyJson(Answer)),
  );
  return yield* Schema.decodeEffect(Schema.Array(row))(result.data);
});
