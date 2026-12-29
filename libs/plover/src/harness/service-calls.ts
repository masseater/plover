import type { AppGraphOf } from "@r_masseater/plover-model/app-graph";
import { apiPath } from "@r_masseater/plover-model/framework-paths";
import type { Path } from "@r_masseater/plover-model/framework-paths";
import { GET_URL_LIMIT, queryBodyOf } from "@r_masseater/plover-model/remote-service";
import { Effect, Option } from "effect";
import type { Miniflare, RequestInit } from "miniflare";

/** @internal */
export type Fetcher = Pick<Miniflare, "dispatchFetch">;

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
  readonly miniflare: Fetcher;
  readonly origin: URL;
  readonly base: Path;
}

/**
 * @hime5 plover.harness.service-calls.sent
 * @internal
 */
export interface Sent {
  readonly url: URL;
  readonly init: RequestInit;
}

/**
 * @hime5 plover.harness.service-calls.problem-type
 * @internal
 */
export const PROBLEM_TYPE = "application/problem+json";

/** @hime5 plover.harness.service-calls.json-type */
const JSON_TYPE = "application/json";

/** @internal */
export const isQuery = (service: Service): boolean => service.method === "GET";

/** @internal */
export const urlAt = (origin: URL, path: string, host: string): URL => {
  const url = new URL(path, origin);
  url.host = host;
  return url;
};

const posted = (url: URL, headers: Readonly<Record<string, string>>, body: string): Sent => ({
  url,
  init: { method: "POST", headers: { "content-type": JSON_TYPE, ...headers }, body },
});

const queried = (
  url: URL,
  headers: Readonly<Record<string, string>>,
  args: string,
): Effect.Effect<Sent> => {
  const asked = new URL(url);
  asked.searchParams.set("args", args);
  if (asked.href.length > GET_URL_LIMIT) {
    return queryBodyOf(args, Option.none()).pipe(Effect.map((body) => posted(url, headers, body)));
  }
  return Effect.succeed({ url: asked, init: { headers } });
};

const sentOf = (target: Target, service: Service, call: Call): Effect.Effect<Sent> => {
  const url = urlAt(target.origin, `${apiPath(target.base)}${service.key}`, call.host);
  const headers = { host: call.host, ...call.headers };
  if (isQuery(service)) {
    return queried(url, headers, call.args);
  }
  return Effect.succeed(posted(url, headers, call.args));
};

/** @internal */
export const calledBy =
  (target: Target): Ask =>
  (service, call) =>
    Effect.gen(function* called() {
      const { url, init } = yield* sentOf(target, service, call);
      const answer = yield* Effect.promise(() => target.miniflare.dispatchFetch(url, init));
      const body = yield* Effect.promise(() => answer.text());
      return { status: answer.status, type: answer.headers.get("content-type") ?? "", body };
    });
