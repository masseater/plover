import cloudflare from "@alchemy.run/cloudflare-runtime/vite";
import {
  PRERENDER_HEADER,
  PRERENDER_HOST,
  prerenderPath,
} from "@r_masseater/plover-model/framework-paths";
import { Array as Arr, Effect, Option, Path, pipe } from "effect";
import type { Scope } from "effect";
import { HttpClient, HttpClientRequest } from "effect/http";
import { preview } from "vite-plus";
import type { PreviewServer } from "vite-plus";

import { BuildError } from "#/build-error/index.ts";
import { toolingCompatibility } from "#/compatibility.ts";

import type { PrerenderTarget } from "./prerender-paths.ts";

/** @hime5 plover.preview-site.any-port */
const ANY_PORT = 0;

/** @hime5 plover.preview-site.name */
const NAME = "plover-prerender";

/**
 * @hime5 plover.preview-site.site
 * @internal
 */
export interface Site {
  readonly client: HttpClient.HttpClient;
  readonly listing: string;
}

const started = (target: PrerenderTarget, path: Path.Path): Promise<PreviewServer> =>
  preview({
    configFile: false,
    root: target.root,
    base: target.base,
    logLevel: "warn",
    environments: {
      ssr: {
        build: {
          outDir: path.dirname(target.worker),
          rolldownOptions: { input: { [path.parse(target.worker).name]: target.worker } },
        },
      },
      client: { build: { outDir: target.client } },
    },
    plugins: [
      cloudflare({
        compatibilityDate: toolingCompatibility.date,
        compatibilityFlags: [...toolingCompatibility.flags],
        worker: { name: NAME, bindings: [], assets: { runWorkerFirst: true } },
      }),
    ],
    preview: { host: PRERENDER_HOST, port: ANY_PORT, strictPort: false, open: false },
  });

const originOf = (server: PreviewServer): Effect.Effect<string, BuildError> =>
  pipe(
    Option.fromNullishOr(server.resolvedUrls),
    Option.flatMap((urls) => Arr.head(urls.local)),
    Option.map((url) => new URL(url).origin),
    Effect.fromOption,
    Effect.mapError(() =>
      BuildError.make({ message: "plover could not start the Worker to prerender pages." }),
    ),
  );

/** @internal */
export const running = (
  target: PrerenderTarget,
): Effect.Effect<Site, BuildError, Path.Path | Scope.Scope | HttpClient.HttpClient> =>
  Effect.gen(function* run() {
    const path = yield* Path.Path;
    const server = yield* Effect.acquireRelease(
      Effect.promise(() => started(target, path)),
      (opened) => Effect.promise(() => opened.close()),
    );
    const origin = yield* originOf(server);
    const client = yield* HttpClient.HttpClient;
    return {
      listing: prerenderPath(target.base),
      client: client.pipe(
        HttpClient.mapRequest(HttpClientRequest.prependUrl(origin)),
        HttpClient.mapRequest(HttpClientRequest.setHeader(PRERENDER_HEADER, "1")),
      ),
    };
  });
