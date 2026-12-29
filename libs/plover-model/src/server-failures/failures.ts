import { Array as Arr, Cause, Option, Predicate, Schema, String as Str, pipe } from "effect";
import type { HttpClientError } from "effect/http";

import { PloverServerDefect } from "./server-defect.ts";
import { PloverServerDenied } from "./server-denied.ts";
import { PloverServerRejected } from "./server-rejected.ts";
import { PloverTransportFailure } from "./transport-failure.ts";

/**
 * @hime5 plover.server-failures.server-failure
 * @internal
 */
export type ServerFailure = PloverServerDefect | PloverServerDenied | PloverServerRejected;

/** @hime5 plover.server-failures.body-limit */
const BODY_LIMIT = 2000;

/** @hime5 plover.server-failures.start */
const START = 0;

/** @hime5 plover.server-failures.success */
const SUCCESS = 200;

/** @hime5 plover.server-failures.redirection */
const REDIRECTION = 300;

/** @hime5 plover.server-failures.server-error */
const SERVER_ERROR = 500;

/** @hime5 plover.server-failures.unauthorized */
const UNAUTHORIZED = 401;

/** @hime5 plover.server-failures.forbidden */
const FORBIDDEN = 403;

/** @hime5 plover.server-failures.denied */
const DENIED = [UNAUTHORIZED, FORBIDDEN];

/** @hime5 plover.server-failures.transport-reason */
const TRANSPORT_REASON = "TransportError";

/** @internal */
export const isSuccess = (status: number): boolean => status >= SUCCESS && status < REDIRECTION;

/** @internal */
export const shortBody = (body: string): string => Str.slice(START, BODY_LIMIT)(body);

const messageOf = (heading: string, body: string): string =>
  Arr.join(Arr.filter([heading, shortBody(body)], Str.isNonEmpty), "\n");

/** @internal */
export const serverFailure = (status: number, key: string, body: string): ServerFailure => {
  const message = messageOf(`HTTP ${status} ${key}`, body);
  if (status === SERVER_ERROR) {
    return PloverServerDefect.make({ message });
  }
  if (Arr.contains(DENIED, status)) {
    return PloverServerDenied.make({ message });
  }
  return PloverServerRejected.make({ message });
};

/**
 * @hime5 plover.server-failures.refused-call
 * @internal
 */
export const RefusedCall = Schema.TaggedStruct("PloverRefusedCall", {
  status: Schema.Finite,
  detail: Schema.String,
});

/** @internal */
export const rpcFailure =
  (key: string) =>
  (cause: Cause.Cause<unknown>): ServerFailure =>
    pipe(
      cause.reasons,
      Arr.filter(Cause.isDieReason),
      Arr.findFirst(({ defect }) => Schema.decodeUnknownOption(RefusedCall)(defect)),
      Option.match({
        onNone: () => PloverServerDefect.make({ message: `RPC defect ${key}` }),
        onSome: ({ status, detail }) => serverFailure(status, key, detail),
      }),
    );

/** @internal */
export const transportFailure = (key: string, cause: unknown): PloverTransportFailure =>
  PloverTransportFailure.make({ message: `Transport failure ${key}`, cause });

/** @internal */
export const isTransportError = (error: HttpClientError.HttpClientError): boolean =>
  Predicate.isTagged(error.reason, TRANSPORT_REASON);

/** @internal */
export const lostOr =
  (key: string) =>
  (
    error: HttpClientError.HttpClientError,
  ): HttpClientError.HttpClientError | PloverTransportFailure => {
    if (isTransportError(error)) {
      return transportFailure(key, error);
    }
    return error;
  };
