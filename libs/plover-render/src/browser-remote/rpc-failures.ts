import {
  isSuccess,
  rpcFailure,
  serverFailure,
  shortBody,
  tracedStreamFailure,
  transportFailure,
} from "@r_masseater/plover-model/server-failures";
import { Cause, Effect, Option, Predicate, Stream } from "effect";
import { HttpClient, HttpClientError } from "effect/http";
import type { HttpClientResponse } from "effect/http";
import type { RpcClientError } from "effect/rpc";

/** @hime5 plover.rpc-failures.http-error */
const HTTP_ERROR = "HttpError";

/** @hime5 plover.rpc-failures.rpc-client-error */
const RPC_CLIENT_ERROR = "RpcClientError";

/** @hime5 plover.rpc-failures.answer */
type Answer = HttpClientResponse.HttpClientResponse;

const statusError =
  (answer: Answer) =>
  (body: string): HttpClientError.HttpClientError => {
    const reason = new HttpClientError.StatusCodeError({
      request: answer.request,
      response: answer,
      description: shortBody(body),
    });
    return new HttpClientError.HttpClientError({ reason });
  };

const statusFailure = (answer: Answer): Effect.Effect<Answer, HttpClientError.HttpClientError> =>
  answer.text.pipe(Effect.map(statusError(answer)), Effect.flatMap(Effect.fail));

const checked = (answer: Answer): Effect.Effect<Answer, HttpClientError.HttpClientError> => {
  if (isSuccess(answer.status)) {
    return Effect.succeed(answer);
  }
  return statusFailure(answer);
};

/** @internal */
export const statusChecked = (client: HttpClient.HttpClient): HttpClient.HttpClient =>
  HttpClient.transformResponse(client, Effect.flatMap(checked));

const failureOf =
  (key: string) =>
  (error: RpcClientError.RpcClientError): unknown => {
    const { reason } = error;
    if (!Predicate.isTagged(reason, HTTP_ERROR)) {
      return error;
    }
    if (reason.kind === "TransportError") {
      return transportFailure(key, error);
    }
    if (reason.cause instanceof HttpClientError.StatusCodeError) {
      const body = Option.getOrElse(Option.fromNullishOr(reason.cause.description), () => "");
      return serverFailure(reason.cause.response.status, key, body);
    }
    return error;
  };

const isClientError = (cause: unknown): cause is RpcClientError.RpcClientError =>
  Predicate.isTagged(cause, RPC_CLIENT_ERROR);

/** @internal */
export const classified =
  (key: string) =>
  <Value, Failure>(
    stream: Stream.Stream<Value, Failure | RpcClientError.RpcClientError>,
  ): Stream.Stream<Value, Failure> =>
    stream.pipe(
      Stream.catchCauseIf(Cause.hasDies, (cause) => cause.pipe(rpcFailure(key), Stream.die)),
      Stream.catchIf(isClientError, (clientError) => clientError.pipe(failureOf(key), Stream.die)),
      tracedStreamFailure,
    );
