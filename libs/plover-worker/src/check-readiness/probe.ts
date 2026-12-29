import { probePath } from "@r_masseater/plover-model/framework-paths";
import { PROBE_HEADER, PROBE_META } from "@r_masseater/plover-render/source-maps";
import { Boolean as Bool, Effect, Layer, Option, Schema, String as Str } from "effect";
import {
  HttpClientError,
  HttpClientRequest,
  HttpRouter,
  HttpServerRequest,
  HttpServerResponse,
} from "effect/http";

import { INTERNAL, hideDefects } from "#/hide-defects/index.ts";
import { template } from "#/implementations/index.ts";
import { base } from "#/remotes/index.ts";
import { workerEnv } from "#/worker-env/index.ts";

const taggedError = Schema.TaggedError;

class PloverProbeDefect extends taggedError<PloverProbeDefect, { readonly brand: unique symbol }>()(
  "PloverProbeDefect",
  { message: Schema.String, cause: Schema.Defect() },
  { identifier: "PloverProbeDefect" },
) {}

/**
 * @hime5 plover.probe.secret-binding
 * @internal
 */
export const PROBE_SECRET = "PLOVER_PROBE_SECRET";

/** @hime5 plover.probe.missing */
const MISSING = 404;

/** @hime5 plover.probe.defect */
const DEFECT = 500;

/** @hime5 plover.probe.cause-url */
const CAUSE_URL = "https://probe.invalid/";

/** @hime5 plover.probe.secret */
const Secret = Schema.declare(
  (input: unknown): input is SecretsStoreSecret =>
    typeof input === "object" && input !== null && "get" in input,
);

/** @hime5 plover.probe.bindings */
const Bindings = Schema.Struct({ [PROBE_SECRET]: Secret });

const secretOf = Schema.decodeUnknownOption(Bindings);

const isProbe: Effect.Effect<boolean, never, HttpServerRequest.HttpServerRequest> = Effect.gen(
  function* probe() {
    const request = yield* HttpServerRequest.HttpServerRequest;
    const header = Option.fromNullishOr(request.headers[PROBE_HEADER]);
    const bindings = secretOf(workerEnv());
    if (Option.isNone(header) || Option.isNone(bindings)) {
      return false;
    }
    const secret = yield* Effect.promise(() => bindings.value[PROBE_SECRET].get());
    return Str.isNonEmpty(secret) && header.value === secret;
  },
);

/** @hime5 plover.probe.missing-response */
const missing = HttpServerResponse.empty({ status: MISSING });

/** @hime5 plover.probe.without-app */
const withoutApp = Str.replace("<!--app-html-->", "")(template);

/** @hime5 plover.probe.probe-html */
const probeHtml = Str.replace("</head>", `<meta name="${PROBE_META}"></head>`)(withoutApp);

/** @hime5 plover.probe.shown-page */
const shownPage = Effect.sync(() => HttpServerResponse.html(probeHtml));

const probeCause = (): HttpClientError.HttpClientError => {
  const request = HttpClientRequest.post(CAUSE_URL);
  const reason = new HttpClientError.TransportError({ request, description: "plover probe" });
  return new HttpClientError.HttpClientError({ reason });
};

/** @hime5 plover.probe.probe-defect */
const probeDefect = Effect.suspend(() =>
  Effect.die(PloverProbeDefect.make({ message: "plover probe", cause: probeCause() })),
).pipe(
  hideDefects,
  Effect.catchCause(() => Effect.succeed(HttpServerResponse.text(INTERNAL, { status: DEFECT }))),
);

const guarded = (
  answer: Effect.Effect<HttpServerResponse.HttpServerResponse>,
): Effect.Effect<
  HttpServerResponse.HttpServerResponse,
  never,
  HttpServerRequest.HttpServerRequest
> =>
  isProbe.pipe(
    Effect.flatMap((probe) =>
      Bool.match(probe, { onTrue: () => answer, onFalse: () => Effect.succeed(missing) }),
    ),
  );

/** @internal */
export const probeLayer: Layer.Layer<never, never, HttpRouter.HttpRouter> = Layer.mergeAll(
  HttpRouter.add("GET", probePath(base), guarded(shownPage)),
  HttpRouter.add("POST", probePath(base), guarded(probeDefect)),
);
