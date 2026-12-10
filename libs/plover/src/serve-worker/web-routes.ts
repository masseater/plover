import { Array as Arr, Effect, pipe } from "effect";
import type { Layer } from "effect";
import { HttpEffect, HttpRouter } from "effect/http";

/**
 * @hime5 plover.web-routes.web-handler
 * @stability experimental
 */
export type WebHandler = (request: Request) => Promise<Response>;

/**
 * @hime5 plover.web-routes.web-endpoint
 * @stability experimental
 */
export type WebEndpoint = Readonly<{
  methods: readonly HttpRouter.Route["method"][];
  path: HttpRouter.PathInput;
  serve: WebHandler;
}>;

const routesOf = ({ methods, path, serve }: WebEndpoint): HttpRouter.Route[] => {
  const handler = Effect.orDie(HttpEffect.fromWebHandler(serve));
  return pipe(
    methods,
    Arr.map((method) => HttpRouter.route(method, path, handler)),
  );
};

/** @stability experimental */
export const webRoutes = (
  endpoints: readonly WebEndpoint[],
): Layer.Layer<never, never, HttpRouter.HttpRouter> =>
  HttpRouter.addAll(pipe(endpoints, Arr.flatMap(routesOf)));
