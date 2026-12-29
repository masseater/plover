import { AccessDenied } from "@r_masseater/plover-model/access";
import { redactEncoded } from "@r_masseater/plover-model/data-class";
import { VersionConflict } from "@r_masseater/plover-model/remote-service";
import { Effect, Option, Record as Rec, Schema, pipe } from "effect";
import type { Cause } from "effect";
import { HttpServerResponse } from "effect/http";

import { INTERNAL, refusalOf, RepeatRefused } from "#/hide-defects/index.ts";
import type { Refusal } from "#/hide-defects/index.ts";

/**
 * @hime5 plover.problem-details.problem-type
 * @internal
 */
export const PROBLEM_TYPE = "application/problem+json";

/** @hime5 plover.problem-details.titles */
const TITLES: Readonly<Record<string, string>> = {
  "400": "Bad Request",
  "401": "Unauthorized",
  "403": "Forbidden",
  "404": "Not Found",
  "409": "Conflict",
  "410": "Gone",
  "413": "Content Too Large",
  "422": "Unprocessable Content",
  "429": "Too Many Requests",
  "500": "Internal Server Error",
  "503": "Service Unavailable",
  "504": "Gateway Timeout",
};

/**
 * @hime5 plover.problem-details.problem-fields
 * @internal
 */
export const ProblemFields = {
  type: Schema.String,
  title: Schema.String,
  status: Schema.Finite,
  detail: Schema.optionalKey(Schema.String),
  instance: Schema.String,
  traceId: Schema.optionalKey(Schema.String),
};

/**
 * @hime5 plover.problem-details.problem-details
 * @internal
 */
export const ProblemDetails = Schema.Struct(ProblemFields);

/**
 * @internal
 */
export type Problem = typeof ProblemDetails.Type;

/** @internal */
export const titleOf = (status: number): string =>
  pipe(
    Rec.get(TITLES, `${status}`),
    Option.getOrElse(() => "Error"),
  );

/** @internal */
export const currentTraceId: Effect.Effect<Option.Option<string>> = Effect.currentSpan.pipe(
  Effect.map((span) => span.traceId),
  Effect.option,
);

/** @hime5 plover.problem-details.relative-base */
const RELATIVE_BASE = "http://plover.invalid";

const pathOf = (url: string): string => new URL(url, RELATIVE_BASE).pathname;

/** @internal */
export const problemOf = (
  status: number,
  url: string,
  detail: Option.Option<string>,
): Effect.Effect<Problem> =>
  Effect.gen(function* problem() {
    const traceId = yield* currentTraceId;
    const known = { type: "about:blank", title: titleOf(status), status, instance: pathOf(url) };
    return { ...known, ...Rec.getSomes({ detail, traceId }) };
  });

/** @internal */
export const problemResponse = (
  problem: Problem,
  headers: Readonly<Record<string, string>>,
): HttpServerResponse.HttpServerResponse =>
  HttpServerResponse.jsonUnsafe(problem, {
    status: problem.status,
    contentType: PROBLEM_TYPE,
    headers: { "cache-control": "no-store", ...headers },
  });

/** @internal */
export const problemAnswer = (
  status: number,
  url: string,
  detail: string,
): Effect.Effect<HttpServerResponse.HttpServerResponse> =>
  problemOf(status, url, Option.some(detail)).pipe(
    Effect.map((found) => problemResponse(found, {})),
  );

/** @hime5 plover.problem-details.defect */
const DEFECT = 500;

/**
 * @hime5 plover.problem-details.refusal-answer
 * @internal
 */
export interface RefusalAnswer {
  readonly status: number;
  readonly detail: string;
  readonly headers: Readonly<Record<string, string>>;
}

/** @hime5 plover.problem-details.refusals */
const REFUSALS = {
  unauthenticated: { status: 401, detail: "Sign in to use this service", headers: {} },
  forbidden: { status: 403, detail: "The signed-in person may not use this service", headers: {} },
  body: { status: 413, detail: "The request body is larger than the service accepts", headers: {} },
  time: { status: 504, detail: "The service did not answer in time", headers: {} },
  items: { status: DEFECT, detail: INTERNAL, headers: {} },
  queries: { status: DEFECT, detail: INTERNAL, headers: {} },
  mismatch: {
    status: 422,
    detail: "The Idempotency-Key was already used for a call with other arguments",
    headers: {},
  },
  unmarked: {
    status: 503,
    detail: "The command did not run, because the Worker could not mark it. Send it again",
    headers: {},
  },
  unrepeatable: {
    status: DEFECT,
    detail: "The command ran once, but its answer is too large to be sent again",
    headers: {},
  },
} as const satisfies Readonly<Record<string, RefusalAnswer>>;

/** @hime5 plover.problem-details.too-many */
const TOO_MANY = 429;

/** @hime5 plover.problem-details.soon */
const SOON = 1;

/** @internal */
export const refusalAnswerOf = (refusal: Refusal): RefusalAnswer => {
  if (Schema.is(AccessDenied)(refusal)) {
    return REFUSALS[refusal.verdict];
  }
  if (Schema.is(RepeatRefused)(refusal)) {
    return REFUSALS[refusal.reason];
  }
  if (refusal.kind === "rate") {
    const seconds = `${refusal.retryAfterSeconds ?? SOON}`;
    return {
      status: TOO_MANY,
      detail: "Too many calls to this service; try again later",
      headers: { "retry-after": seconds },
    };
  }
  return REFUSALS[refusal.kind];
};

/** @internal */
export const refusalAnswer = (
  url: string,
  refusal: Refusal,
): Effect.Effect<HttpServerResponse.HttpServerResponse> => {
  const { status, detail, headers } = refusalAnswerOf(refusal);
  return problemOf(status, url, Option.some(detail)).pipe(
    Effect.map((found) => problemResponse(found, headers)),
  );
};

/** @internal */
export const causeAnswer =
  (url: string) =>
  (cause: Cause.Cause<unknown>): Effect.Effect<HttpServerResponse.HttpServerResponse> =>
    cause.pipe(
      refusalOf,
      Option.match({
        onNone: () => problemAnswer(DEFECT, url, INTERNAL),
        onSome: (refusal) => refusalAnswer(url, refusal),
      }),
    );

/** @hime5 plover.problem-details.rejected */
const REJECTED = 422;

/** @hime5 plover.problem-details.conflict */
const CONFLICT = 409;

/** @hime5 plover.problem-details.rejections */
const REJECTIONS = {
  "409": "The data changed since it was read",
  "422": "The service refused the arguments",
} as const;

/** @hime5 plover.problem-details.rejected-json */
const RejectedJson = Schema.fromJsonString(
  Schema.Struct({ ...ProblemFields, failure: Schema.Unknown }),
);

const rejectedStatus = (error: unknown): typeof REJECTED | typeof CONFLICT => {
  if (Schema.is(VersionConflict)(error)) {
    return CONFLICT;
  }
  return REJECTED;
};

/** @internal */
export const rejectionAnswer =
  <Failure>(schema: Schema.Codec<Failure, unknown>, url: string) =>
  (error: Failure): Effect.Effect<HttpServerResponse.HttpServerResponse> => {
    const status = rejectedStatus(error);
    const failure = Schema.encodeEffect(Schema.toCodecJson(schema))(error).pipe(
      Effect.map(redactEncoded(schema)),
    );
    const problem = problemOf(status, url, Option.some(REJECTIONS[status]));
    return Effect.all([problem, failure], { concurrency: 1 }).pipe(
      Effect.flatMap(([found, encoded]) =>
        Schema.encodeEffect(RejectedJson)({ ...found, failure: encoded }),
      ),
      Effect.orDie,
      Effect.map((text) =>
        HttpServerResponse.text(text, {
          status,
          contentType: PROBLEM_TYPE,
          headers: { "cache-control": "no-store" },
        }),
      ),
    );
  };
