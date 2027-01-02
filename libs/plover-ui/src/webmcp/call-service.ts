import { apiPath } from "@r_masseater/plover-model/framework-paths";
import type { Path } from "@r_masseater/plover-model/framework-paths";
import { queryBodyOf, tooLongForGet } from "@r_masseater/plover-model/remote-service";
import { isSuccess, serverFailure } from "@r_masseater/plover-model/server-failures";
import { Effect, Option, Schema } from "effect";
import { HttpClient, HttpClientRequest } from "effect/http";
import type { HttpClientError, HttpClientResponse } from "effect/http";

/**
 * @hime5 plover.webmcp.failure
 * @internal
 */
export type Failure =
  | HttpClientError.HttpClientError
  | Schema.SchemaError
  | ReturnType<typeof serverFailure>;

/** @hime5 plover.webmcp.json-text */
const JsonText = Schema.Unknown.pipe(Schema.fromJsonString);

const postedOf = (url: string, text: string): HttpClientRequest.HttpClientRequest =>
  HttpClientRequest.post(url).pipe(HttpClientRequest.bodyText(text, "application/json"));

const requestOf = (
  base: Path,
  key: string,
  args: Readonly<{ query: boolean; text: string }>,
): Effect.Effect<HttpClientRequest.HttpClientRequest> => {
  const url = `${apiPath(base)}${key}`;
  const { query, text } = args;
  if (!query) {
    return Effect.succeed(postedOf(url, text));
  }
  const get = HttpClientRequest.get(url, { urlParams: { args: text } });
  if (tooLongForGet(get)) {
    return queryBodyOf(text, Option.none()).pipe(Effect.map((body) => postedOf(url, body)));
  }
  return Effect.succeed(get);
};

/**
 * @hime5 plover.webmcp.endpoint
 * @internal
 */
export interface Endpoint {
  readonly base: Path;
  readonly key: string;
  readonly query: boolean;
}

const answerOf =
  (key: string) =>
  (response: HttpClientResponse.HttpClientResponse): Effect.Effect<unknown, Failure> => {
    if (isSuccess(response.status)) {
      return response.json;
    }
    return response.text.pipe(
      Effect.flatMap((body) => Effect.fail(serverFailure(response.status, key, body))),
    );
  };

/** @internal */
export const callService = ({
  base,
  key,
  query,
}: Endpoint): ((input: unknown) => Effect.Effect<unknown, Failure, HttpClient.HttpClient>) =>
  Effect.fnUntraced(function* call(
    input: unknown,
  ): Effect.fn.Return<unknown, Failure, HttpClient.HttpClient> {
    const text = yield* Schema.encodeEffect(JsonText)(input ?? {});
    const client = yield* HttpClient.HttpClient;
    const request = yield* requestOf(base, key, { query, text });
    const response = yield* client.execute(request);
    return yield* answerOf(key)(response);
  });
