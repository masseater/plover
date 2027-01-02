import { Loopback } from "@alchemy.run/cloudflare-runtime/core/globals/Loopback";
import { DEFAULT_COMPATIBILITY_DATE } from "@alchemy.run/cloudflare-runtime/core/internal/constants";
import { Service } from "@alchemy.run/cloudflare-runtime/core/Plugin";
import type { PluginConfig } from "@alchemy.run/cloudflare-runtime/core/Plugin";
import { PluginContext } from "@alchemy.run/cloudflare-runtime/core/PluginContext";
import { Array as Arr, Effect, Option, Record as Rec, pipe } from "effect";
import { HttpServerRequest, HttpServerResponse } from "effect/http";

/** @hime5 kelvorin.edge.asked-header */
export const ASKED_HEADER = "x-asked-under-test";

/** @hime5 kelvorin.edge.url-header */
const URL_HEADER = "x-url-under-test";

/** @hime5 kelvorin.edge.upstream */
const UPSTREAM = "NEXT";

/** @hime5 kelvorin.edge.incoming */
const INCOMING = `export default {
  fetch(request, env) {
    const asked = request.headers.get("${ASKED_HEADER}");
    if (asked === null) {
      return env.${UPSTREAM}.fetch(request);
    }
    const { url, headers } = JSON.parse(decodeURIComponent(asked));
    const own = new Headers(headers);
    own.set("host", new URL(url).host);
    return env.${UPSTREAM}.fetch(new Request(new Request(url, request), { headers: own }));
  },
};`;

/** @hime5 kelvorin.edge.outgoing */
const OUTGOING = `export default {
  fetch(request, env) {
    const headers = new Headers(request.headers);
    headers.set("${URL_HEADER}", request.url);
    return env.${UPSTREAM}.fetch(new Request(request, { headers }));
  },
};`;

/** @hime5 kelvorin.edge.answer */
export type Answer = (url: string, body: string) => unknown;

/** @hime5 kelvorin.edge.edge-of */
type EdgeOf = Readonly<{
  answer?: Answer | undefined;
  services?: Readonly<Record<string, string>> | undefined;
}>;

export class Edge extends Service<Edge>()("cloudflare-runtime/plugin/WorkerUnderTest") {}

/** @hime5 kelvorin.edge.names */
const NAMES = { incoming: "under-test:incoming", outgoing: "under-test:outgoing" } as const;

export const serviceOf = (binding: string): string => `under-test:${binding}`;

/** @hime5 kelvorin.edge.worker-source */
type WorkerSource = Readonly<{
  compatibilityDate: string;
  modules: { name: string; esModule: string }[];
}>;

const workerOf = (source: string): WorkerSource => ({
  compatibilityDate: DEFAULT_COMPATIBILITY_DATE,
  modules: [{ name: "index.js", esModule: source }],
});

const answeredBy = Effect.fn(function* answeredBy(answer: Answer) {
  const request = yield* HttpServerRequest.HttpServerRequest;
  const body = yield* request.text;
  return yield* HttpServerResponse.json(answer(request.headers[URL_HEADER] ?? "", body));
});

const outgoingTo = Effect.fn(function* outgoingTo(answer: Answer) {
  const context = yield* PluginContext;
  const loopback = yield* context.get(Loopback);
  const service = yield* loopback.api.route(NAMES.outgoing, answeredBy(answer));
  return {
    services: [
      {
        name: NAMES.outgoing,
        worker: { ...workerOf(OUTGOING), bindings: [{ name: UPSTREAM, service }] },
      },
    ],
    userWorker: { globalOutbound: { name: NAMES.outgoing } },
  } satisfies PluginConfig;
});

export const edgeOf = ({ answer, services = {} }: EdgeOf): Edge["Service"] => ({
  middlewares: [
    { name: NAMES.incoming, order: -3, worker: workerOf(INCOMING), upstreamBindingName: UPSTREAM },
  ],
  services: pipe(
    Rec.toEntries(services),
    Arr.map(([binding, source]) => ({ name: serviceOf(binding), worker: workerOf(source) })),
  ),
  defer: Option.match(Option.fromUndefinedOr(answer), {
    onNone: () => Effect.succeed({}),
    onSome: outgoingTo,
  }),
});
