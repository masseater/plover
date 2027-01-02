import { Effect } from "effect";
import { HttpServerRequest, HttpServerResponse } from "effect/http";

/** @hime5 plover.forward.bad-request */
const BAD_REQUEST = 400;

/** @internal */
export const forward =
  (receive: (request: Request) => Promise<Response>) =>
  (
    request: HttpServerRequest.HttpServerRequest,
  ): Effect.Effect<HttpServerResponse.HttpServerResponse> =>
    HttpServerRequest.toWeb(request).pipe(
      Effect.flatMap((web) => Effect.promise(() => receive(web))),
      Effect.map(HttpServerResponse.fromWeb),
      Effect.catchTag("RequestParseError", () =>
        Effect.succeed(HttpServerResponse.empty({ status: BAD_REQUEST })),
      ),
      Effect.orDie,
    );
