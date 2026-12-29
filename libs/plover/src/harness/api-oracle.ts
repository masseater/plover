import type { AppGraphOf } from "@r_masseater/plover-model/app-graph";
import { GET_URL_LIMIT, queryBodyOf } from "@r_masseater/plover-model/remote-service";
import { Array as Arr, Effect, Option, Schema, String as Str, pipe } from "effect";
import type { Miniflare, RequestInit } from "miniflare";

import type { Check, Diagnostic } from "#/build-error/index.ts";
import { diagnosticOf } from "#/build-error/index.ts";

import { jsonSampleOf } from "./json-samples.ts";

/** @internal */
export type Fetcher = Pick<Miniflare, "dispatchFetch">;

type Service = AppGraphOf["services"][number];

/** @hime5 plover.harness.api-oracle.answer */
interface Answer {
  readonly status: number;
  readonly type: string;
  readonly body: string;
}

/** @hime5 plover.harness.api-oracle.call */
interface Call {
  readonly host: string;
  readonly args: string;
  readonly headers?: Readonly<Record<string, string>>;
}

/** @hime5 plover.harness.api-oracle.local-host */
const LOCAL_HOST = "localhost";

/** @hime5 plover.harness.api-oracle.visitor-host */
const VISITOR_HOST = "oracle.invalid";

/** @hime5 plover.harness.api-oracle.problem-type */
const PROBLEM_TYPE = "application/problem+json";

/** @hime5 plover.harness.api-oracle.json-type */
const JSON_TYPE = "application/json";

/** @hime5 plover.harness.api-oracle.bad-request */
const BAD_REQUEST = 400;

/** @hime5 plover.harness.api-oracle.forbidden */
const FORBIDDEN = 403;

/** @hime5 plover.harness.api-oracle.unauthorized */
const UNAUTHORIZED = 401;

/** @hime5 plover.harness.api-oracle.too-many */
const TOO_MANY = 429;

/** @hime5 plover.harness.api-oracle.internal */
const INTERNAL = 500;

/** @hime5 plover.harness.api-oracle.mismatch */
const MISMATCH = 422;

/** @hime5 plover.harness.api-oracle.preview */
const PREVIEW = 200;

/** @hime5 plover.harness.api-oracle.samples */
const SAMPLES = 3;

/** @hime5 plover.harness.api-oracle.success-below */
const SUCCESS_BELOW = 300;

/** @hime5 plover.harness.api-oracle.broken-json */
const BROKEN_JSON = '{"';

/** @hime5 plover.harness.api-oracle.access-check */
const ACCESS_CHECK: Check = {
  invariantId: "plover:oracle/access",
  contract:
    "A visitor who is not signed in gets 401 or 403 as application/problem+json from every service that is not public",
  fix: "guarded(() => Service)(Service.key, { access: ownerAccess() })",
};

/** @hime5 plover.harness.api-oracle.cross-site-check */
const CROSS_SITE_CHECK: Check = {
  invariantId: "plover:oracle/cross-site",
  contract: "A command called from another site (Sec-Fetch-Site: cross-site) is refused with 403",
  fix: "Serve every command through plover's server(), which refuses writes from other sites",
};

/** @hime5 plover.harness.api-oracle.invalid-check */
const INVALID_CHECK: Check = {
  invariantId: "plover:oracle/invalid-input",
  contract: "Arguments that are not the service's JSON answer 400 as application/problem+json",
  fix: "Declare the arguments with Schema and read them only through the service's args",
};

/** @hime5 plover.harness.api-oracle.defect-check */
const DEFECT_CHECK: Check = {
  invariantId: "plover:oracle/defect",
  contract: "No input makes a service answer 500; expected failures are declared errors",
  fix: "Effect.fail(new TodoNotFound({ id })) with TodoNotFound in the service's error schema",
};

/** @hime5 plover.harness.api-oracle.idempotency-check */
const IDEMPOTENCY_CHECK: Check = {
  invariantId: "plover:oracle/idempotency",
  contract:
    "A command sent again with the same Idempotency-Key gets the same answer, and with other arguments 422",
  fix: "Keep the command behind plover's server(), which records answers by Idempotency-Key",
};

const isQuery = (service: Service): boolean => service.method === "GET";

const postedOf = (
  url: URL,
  headers: Readonly<Record<string, string>>,
  body: string,
): Readonly<{ url: URL; init: RequestInit }> => ({
  url,
  init: { method: "POST", headers: { "content-type": JSON_TYPE, ...headers }, body },
});

const queryRequestOf = (
  url: URL,
  headers: Readonly<Record<string, string>>,
  args: string,
): Effect.Effect<Readonly<{ url: URL; init: RequestInit }>> => {
  const asked = new URL(url);
  asked.searchParams.set("args", args);
  if (asked.href.length > GET_URL_LIMIT) {
    return queryBodyOf(args, Option.none()).pipe(
      Effect.map((body) => postedOf(url, headers, body)),
    );
  }
  return Effect.succeed({ url: asked, init: { headers } });
};

const requestOf = (
  origin: URL,
  service: Service,
  call: Call,
): Effect.Effect<Readonly<{ url: URL; init: RequestInit }>> => {
  const url = new URL(origin);
  url.host = call.host;
  url.pathname = `${url.pathname}_api/${service.key}`;
  const headers = { host: call.host, ...call.headers };
  if (isQuery(service)) {
    return queryRequestOf(url, headers, call.args);
  }
  return Effect.succeed(postedOf(url, headers, call.args));
};

const askedBy =
  (miniflare: Fetcher, origin: URL) =>
  (service: Service, call: Call): Effect.Effect<Answer> =>
    Effect.gen(function* asked() {
      const { url, init } = yield* requestOf(origin, service, call);
      const answer = yield* Effect.promise(() => miniflare.dispatchFetch(url, init));
      const body = yield* Effect.promise(() => answer.text());
      return {
        status: answer.status,
        type: answer.headers.get("content-type") ?? "",
        body,
      };
    });

type Ask = ReturnType<typeof askedBy>;

const isProblem = (answer: Answer): boolean => pipe(answer.type, Str.startsWith(PROBLEM_TYPE));

const described = (service: Service, answer: Answer): string =>
  `${service.key} answered ${answer.status.toString()} ${answer.type}: ${pipe(answer.body, Str.takeLeft(PREVIEW))}`;

const encodeArgs = Schema.encodeUnknownEffect(Schema.fromJsonString(Schema.Unknown));

const samplesOf = (service: Service): Effect.Effect<readonly string[]> =>
  Effect.forEach(
    Arr.makeBy(SAMPLES, (index) => index),
    () =>
      jsonSampleOf(service.args ?? {}).pipe(
        Effect.flatMap(encodeArgs),
        Effect.orElseSucceed(() => "{}"),
      ),
    { concurrency: 1 },
  );

const accessFindings = (
  ask: Ask,
  service: Service,
  args: string,
): Effect.Effect<readonly Diagnostic[]> =>
  Effect.gen(function* access() {
    if (service.access === "public") {
      return [];
    }
    const answer = yield* ask(service, { host: VISITOR_HOST, args });
    const refused =
      (answer.status === UNAUTHORIZED || answer.status === FORBIDDEN) && isProblem(answer);
    if (refused || answer.status === TOO_MANY) {
      return [];
    }
    return [diagnosticOf(ACCESS_CHECK, service.key)(described(service, answer))];
  });

const crossSiteFindings = (
  ask: Ask,
  service: Service,
  args: string,
): Effect.Effect<readonly Diagnostic[]> =>
  Effect.gen(function* crossSite() {
    if (isQuery(service)) {
      return [];
    }
    const answer = yield* ask(service, {
      host: LOCAL_HOST,
      args,
      headers: { "sec-fetch-site": "cross-site" },
    });
    if (answer.status === FORBIDDEN || answer.status === TOO_MANY) {
      return [];
    }
    return [diagnosticOf(CROSS_SITE_CHECK, service.key)(described(service, answer))];
  });

const invalidFindings = (ask: Ask, service: Service): Effect.Effect<readonly Diagnostic[]> =>
  Effect.gen(function* invalid() {
    const answer = yield* ask(service, { host: LOCAL_HOST, args: BROKEN_JSON });
    if ((answer.status === BAD_REQUEST && isProblem(answer)) || answer.status === TOO_MANY) {
      return [];
    }
    return [diagnosticOf(INVALID_CHECK, service.key)(described(service, answer))];
  });

const defectFindings = (
  ask: Ask,
  service: Service,
  samples: readonly string[],
): Effect.Effect<readonly Diagnostic[]> =>
  Effect.forEach(samples, (args) => ask(service, { host: LOCAL_HOST, args }), {
    concurrency: 1,
  }).pipe(
    Effect.map((answers) =>
      pipe(
        answers,
        Arr.filter((answer) => answer.status === INTERNAL),
        Arr.map((answer) => diagnosticOf(DEFECT_CHECK, service.key)(described(service, answer))),
      ),
    ),
  );

const idempotencyFindings = (
  ask: Ask,
  service: Service,
  samples: readonly string[],
): Effect.Effect<readonly Diagnostic[]> =>
  Effect.gen(function* idempotent() {
    const [first = "{}", second = "{}"] = samples;
    const headers = {
      "idempotency-key": `plover-oracle-${service.key}-${first.length.toString()}`,
    };
    const call = { host: LOCAL_HOST, args: first, headers };
    const once = yield* ask(service, call);
    if (isQuery(service) || once.status >= SUCCESS_BELOW) {
      return [];
    }
    const again = yield* ask(service, call);
    const other = yield* Effect.forEach(
      pipe(
        [second],
        Arr.filter((args) => args !== first),
      ),
      (args) => ask(service, { ...call, args }),
      { concurrency: 1 },
    );
    const report = diagnosticOf(IDEMPOTENCY_CHECK, service.key);
    return pipe(
      [
        ...pipe(
          [again],
          Arr.filter((found) => found.status !== once.status || found.body !== once.body),
        ),
        ...pipe(
          other,
          Arr.filter((found) => found.status !== MISMATCH),
        ),
      ],
      Arr.map((found) => report(described(service, found))),
    );
  });

const serviceFindings =
  (ask: Ask) =>
  (service: Service): Effect.Effect<readonly Diagnostic[]> =>
    Effect.gen(function* checked() {
      const samples = yield* samplesOf(service);
      const [args = "{}"] = samples;
      const found = yield* Effect.all(
        [
          accessFindings(ask, service, args),
          crossSiteFindings(ask, service, args),
          invalidFindings(ask, service),
          defectFindings(ask, service, samples),
          idempotencyFindings(ask, service, samples),
        ],
        { concurrency: 1 },
      );
      return Arr.flatten(found);
    });

/** @internal */
export const apiFindings = (
  miniflare: Fetcher,
  origin: URL,
  graph: AppGraphOf,
): Effect.Effect<readonly Diagnostic[]> => {
  const base = new URL(graph.base, origin);
  const served = pipe(
    graph.services,
    Arr.filter(({ shape }) => shape !== "stream"),
  );
  return Effect.forEach(served, serviceFindings(askedBy(miniflare, base)), {
    concurrency: 1,
  }).pipe(Effect.map(Arr.flatten));
};
