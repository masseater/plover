import { Credentials, formatHeaders } from "@distilled.cloud/cloudflare/Credentials";
import { Effect, Schema } from "effect";
import { HttpClient, HttpClientRequest, HttpClientResponse } from "effect/http";

import type { TimeRange } from "#/window/index.ts";

/** @hime5 cloudflare-logs.trace-timeline.sql.answer */
const Answer = Schema.Struct({
  result: Schema.Struct({ data: Schema.Array(Schema.Unknown) }),
});

/** @internal */
export const querySql = Effect.fn(function* querySql<Row extends Schema.Top>(
  accountId: string,
  query: string,
  range: TimeRange,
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
        start: new Date(range.from).toISOString(),
        end: new Date(range.to).toISOString(),
      },
    }),
  );
  const response = yield* HttpClient.execute(request);
  const { result } = yield* HttpClientResponse.filterStatusOk(response).pipe(
    Effect.flatMap(HttpClientResponse.schemaBodyJson(Answer)),
  );
  return yield* Schema.decodeUnknownEffect(Schema.Array(row))(result.data);
});
