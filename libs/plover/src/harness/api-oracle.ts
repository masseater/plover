import type { AppGraphOf } from "@r_masseater/plover-model/app-graph";
import { IDEMPOTENCY_HEADER } from "@r_masseater/plover-model/remote-service";
import { Array as Arr, Effect, Schema, String as Str, pipe } from "effect";
import type { HttpClient } from "effect/http";

import type { Check, Diagnostic } from "#/build-error/index.ts";
import { diagnosticOf } from "#/build-error/index.ts";

import { jsonSamplesOf } from "./json-samples.ts";
import { PROBLEM_TYPE, calledBy, isQuery } from "./service-calls.ts";
import type { Answer, Ask, Service, Target } from "./service-calls.ts";
import { streamedBy } from "./stream-calls.ts";

/** @hime5 plover.harness.api-oracle.local-host */
const LOCAL_HOST = "localhost";

/** @hime5 plover.harness.api-oracle.visitor-host */
const VISITOR_HOST = "oracle.invalid";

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

const isStream = (service: Service): boolean => service.shape === "stream";

const isProblem = (answer: Answer): boolean => pipe(answer.type, Str.startsWith(PROBLEM_TYPE));

const described = (service: Service, answer: Answer): string =>
  `${service.key} answered ${answer.status.toString()} ${answer.type}: ${pipe(answer.body, Str.takeLeft(PREVIEW))}`;

const encodeArgs = Schema.encodeUnknownEffect(Schema.fromJsonString(Schema.Unknown));

/** @hime5 plover.harness.api-oracle.once */
const ONCE = 1;

/** @hime5 plover.harness.api-oracle.sequential */
const SEQUENTIAL = { concurrency: 1 } as const;

/** @hime5 plover.harness.api-oracle.tried */
interface Tried {
  readonly args: string;
  readonly answer: Answer;
}

const triedWith = (ask: Ask, service: Service): Effect.Effect<readonly Tried[]> =>
  Effect.gen(function* tried() {
    const samples = yield* jsonSamplesOf(service.args ?? {}, SAMPLES);
    const texts = yield* Effect.forEach(samples, (sample) => encodeArgs(sample), SEQUENTIAL);
    const askWith = (args: string): Effect.Effect<Tried> =>
      ask(service, { host: LOCAL_HOST, args }).pipe(Effect.map((answer) => ({ args, answer })));
    return yield* Effect.forEach(texts, askWith, SEQUENTIAL);
  }).pipe(Effect.orDie);

const acceptedIn = (service: Service, tried: readonly Tried[]): Effect.Effect<readonly string[]> =>
  Effect.gen(function* accepted() {
    const taken = pipe(
      tried,
      Arr.filter(({ answer }) => answer.status !== BAD_REQUEST),
      Arr.map(({ args }) => args),
      Arr.dedupe,
    );
    if (Arr.isReadonlyArrayEmpty(taken)) {
      yield* Effect.logWarning(
        `${service.key} accepted none of the generated arguments, so its access and idempotency were not checked.`,
      );
    }
    return taken;
  });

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
    if (isStream(service)) {
      return [];
    }
    const answer = yield* ask(service, { host: LOCAL_HOST, args: BROKEN_JSON });
    if ((answer.status === BAD_REQUEST && isProblem(answer)) || answer.status === TOO_MANY) {
      return [];
    }
    return [diagnosticOf(INVALID_CHECK, service.key)(described(service, answer))];
  });

const defectFindings = (service: Service, tried: readonly Tried[]): readonly Diagnostic[] =>
  pipe(
    tried,
    Arr.filter(({ answer }) => answer.status === INTERNAL),
    Arr.map(({ answer }) => diagnosticOf(DEFECT_CHECK, service.key)(described(service, answer))),
  );

const repeatedFindings = (
  ask: Ask,
  service: Service,
  [args, ...others]: Arr.NonEmptyReadonlyArray<string>,
): Effect.Effect<readonly Diagnostic[]> =>
  Effect.gen(function* repeated() {
    const call = {
      host: LOCAL_HOST,
      args,
      headers: { [IDEMPOTENCY_HEADER]: `plover-oracle-${service.key}` },
    };
    const once = yield* ask(service, call);
    if (once.status >= SUCCESS_BELOW) {
      return [];
    }
    const again = yield* ask(service, call);
    const askWith = (other: string): Effect.Effect<Answer> =>
      ask(service, { ...call, args: other });
    const changed = yield* Effect.forEach(others, askWith, SEQUENTIAL);
    const isNew = ({ status, body }: Answer): boolean =>
      status !== once.status || body !== once.body;
    const broken = [
      ...pipe([again], Arr.filter(isNew)),
      ...pipe(
        changed,
        Arr.filter(({ status }) => status !== MISMATCH),
      ),
    ];
    return pipe(
      broken,
      Arr.map((found) => diagnosticOf(IDEMPOTENCY_CHECK, service.key)(described(service, found))),
    );
  });

const acceptedFindings = (
  ask: Ask,
  service: Service,
  accepted: readonly string[],
): Effect.Effect<readonly Diagnostic[]> =>
  Effect.gen(function* checked() {
    if (!Arr.isReadonlyArrayNonEmpty(accepted)) {
      return [];
    }
    const access = yield* accessFindings(ask, service, Arr.headNonEmpty(accepted));
    if (isQuery(service) || isStream(service)) {
      return access;
    }
    const repeated = yield* repeatedFindings(ask, service, accepted);
    return [...access, ...repeated];
  });

const askerOf =
  (target: Target): Ask =>
  (service, call) => {
    if (isStream(service)) {
      return streamedBy(target)(service, call);
    }
    return calledBy(target)(service, call);
  };

const serviceFindings =
  (ask: Ask) =>
  (service: Service): Effect.Effect<readonly Diagnostic[]> =>
    Effect.gen(function* checked() {
      const tried = yield* triedWith(ask, service);
      const accepted = yield* acceptedIn(service, tried);
      const guarded = yield* acceptedFindings(ask, service, accepted);
      const crossSite = yield* Effect.forEach(
        Arr.take(tried, ONCE),
        ({ args }) => crossSiteFindings(ask, service, args),
        SEQUENTIAL,
      );
      const invalid = yield* invalidFindings(ask, service);
      const defects = defectFindings(service, tried);
      return [...guarded, ...Arr.flatten(crossSite), ...invalid, ...defects];
    });

/** @internal */
export const apiFindings = (
  { client, url }: Readonly<{ client: HttpClient.HttpClient; url: URL }>,
  graph: AppGraphOf,
): Effect.Effect<readonly Diagnostic[]> => {
  const target = { client, origin: url, base: graph.base };
  return Effect.forEach(graph.services, serviceFindings(askerOf(target)), SEQUENTIAL).pipe(
    Effect.map(Arr.flatten),
  );
};
