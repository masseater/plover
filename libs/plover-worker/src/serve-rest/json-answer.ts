import { sha256Of } from "@r_masseater/quinvaro";
import { Effect, Option } from "effect";
import { Headers, HttpServerResponse } from "effect/http";
import type { HttpServerRequest } from "effect/http";

/** @hime5 plover.json-answer.json-type */
const JSON_TYPE = "application/json";

/** @hime5 plover.json-answer.unchanged */
const UNCHANGED = 304;

/** @hime5 plover.json-answer.revalidate */
const REVALIDATE = "private, no-cache";

/**
 * @hime5 plover.json-answer.never
 * @internal
 */
export const NEVER = "no-store";

const json =
  (cache: string) =>
  (body: string): HttpServerResponse.HttpServerResponse =>
    HttpServerResponse.text(body, { contentType: JSON_TYPE, headers: { "cache-control": cache } });

/** @internal */
export const freshJson: (body: string) => HttpServerResponse.HttpServerResponse = json(NEVER);

const revalidated =
  (request: HttpServerRequest.HttpServerRequest, body: string) =>
  (digest: string): HttpServerResponse.HttpServerResponse => {
    const tag = `W/"${digest}"`;
    if (Option.contains(Headers.get(request.headers, "if-none-match"), tag)) {
      return HttpServerResponse.empty({
        status: UNCHANGED,
        headers: { "cache-control": REVALIDATE, etag: tag },
      });
    }
    return json(REVALIDATE)(body).pipe(HttpServerResponse.setHeader("etag", tag));
  };

/** @internal */
export const jsonAnswer =
  (request: HttpServerRequest.HttpServerRequest) =>
  (body: string): Effect.Effect<HttpServerResponse.HttpServerResponse> => {
    if (request.method === "GET") {
      return sha256Of(body).pipe(Effect.map(revalidated(request, body)));
    }
    return Effect.succeed(freshJson(body));
  };
