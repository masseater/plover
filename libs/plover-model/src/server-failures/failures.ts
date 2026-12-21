import { Array as Arr, Predicate, String as Str } from "effect";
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

const messageOf = (heading: string, body: string): string =>
  Arr.join(Arr.filter([heading, Str.slice(START, BODY_LIMIT)(body)], Str.isNonEmpty), "\n");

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

/** @internal */
export const rpcDefect = (key: string): PloverServerDefect =>
  PloverServerDefect.make({ message: `RPC defect ${key}` });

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
