import { flow, Array as Arr, Effect, Option, Record as Rec, pipe } from "effect";

import { SERVER_RESPONSE_HEADERS } from "#/policy/index.ts";

const addMissingHeaders = (response: Response): Response => {
  const missing = pipe(
    Rec.toEntries(SERVER_RESPONSE_HEADERS),
    Arr.filter(([name]) => !response.headers.has(name)),
  );
  for (const [name, value] of missing) {
    response.headers.set(name, value);
  }
  return response;
};

const addInPlace = Option.liftThrowable(addMissingHeaders);

const withSecurityHeaders = (response: Response): Response =>
  pipe(
    addInPlace(response),
    Option.getOrElse(() => addMissingHeaders(new Response(response.body, response))),
  );

/** @hime5 workers-otel.secure-response.serve */
type Serve = () => PromiseLike<Response> | Response;

export const securedResponse: (serve: Serve) => Promise<Response> = flow((serve: Serve) => {
  const pending = Promise.resolve(serve());
  return Effect.promise(() => pending).pipe(Effect.map(withSecurityHeaders));
}, Effect.runPromise);
