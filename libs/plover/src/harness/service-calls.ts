import type { AppGraphOf } from "@r_masseater/plover-model/app-graph";
import { apiPath } from "@r_masseater/plover-model/framework-paths";
import type { Path } from "@r_masseater/plover-model/framework-paths";
import { GET_URL_LIMIT, queryBodyOf } from "@r_masseater/plover-model/remote-service";
import { Effect, Option } from "effect";
import { HttpClientRequest } from "effect/http";
import type { HttpClient, HttpClientError, HttpClientResponse } from "effect/http";

/** @internal */
export type Service = AppGraphOf["services"][number];

/**
 * @hime5 plover.harness.service-calls.answer
 * @internal
 */
export interface Answer {
  readonly status: number;
  readonly type: string;
  readonly body: string;
}

/**
 * @hime5 plover.harness.service-calls.call
 * @internal
 */
export interface Call {
  readonly host: string;
  readonly args: string;
  readonly headers?: Readonly<Record<string, string>>;
}

/**
 * @internal
 * @hime5 plover.harness.service-calls.ask
 */
export type Ask = (service: Service, call: Call) => Effect.Effect<Answer>;

/**
 * @hime5 plover.harness.service-calls.target
 * @internal
 */
export interface Target {
  readonly client: HttpClient.HttpClient;
  readonly origin: URL;
  readonly base: Path;
}

/**
 * @hime5 plover.harness.service-calls.problem-type
 * @internal
 */
export const PROBLEM_TYPE = "application/problem+json";

/** @hime5 plover.harness.service-calls.json-type */
const JSON_TYPE = "application/json";

/** @hime5 plover.harness.service-calls.posted */
interface Posted {
  readonly type: string;
  readonly headers?: Call["headers"];
  readonly body: string;
}

/** @internal */
export const isQuery = (service: Service): boolean => service.method === "GET";

/** @internal */
export const urlAt = (origin: URL, path: string, host: string): URL => {
  const url = new URL(path, origin);
  url.host = host;
  return url;
};

/** @internal */
export const posted = (
  url: URL,
  { type, headers = {}, body }: Posted,
): HttpClientRequest.HttpClientRequest =>
  HttpClientRequest.post(url).pipe(
    HttpClientRequest.bodyText(body, type),
    HttpClientRequest.setHeaders(headers),
  );

const queried = (
  url: URL,
  { args, headers = {} }: Call,
): Effect.Effect<HttpClientRequest.HttpClientRequest> => {
  const asked = new URL(url);
  asked.searchParams.set("args", args);
  if (asked.href.length > GET_URL_LIMIT) {
    return queryBodyOf(args, Option.none()).pipe(
      Effect.map((body) => posted(url, { type: JSON_TYPE, headers, body })),
    );
  }
  return Effect.succeed(HttpClientRequest.get(asked, { headers }));
};

const sentOf = (
  target: Target,
  service: Service,
  call: Call,
): Effect.Effect<HttpClientRequest.HttpClientRequest> => {
  const url = urlAt(target.origin, `${apiPath(target.base)}${service.key}`, call.host);
  if (isQuery(service)) {
    return queried(url, call);
  }
  return Effect.succeed(posted(url, { type: JSON_TYPE, headers: call.headers, body: call.args }));
};

/** @internal */
export const answerOf = (
  answer: HttpClientResponse.HttpClientResponse,
): Effect.Effect<Answer, HttpClientError.HttpClientError> =>
  answer.text.pipe(
    Effect.map((body) => ({
      status: answer.status,
      type: answer.headers["content-type"] ?? "",
      body,
    })),
  );

/** @internal */
export const calledBy =
  (target: Target): Ask =>
  (service, call) =>
    Effect.gen(function* called() {
      const request = yield* sentOf(target, service, call);
      const answer = yield* target.client.execute(request);
      return yield* answerOf(answer);
    }).pipe(Effect.orDie);
