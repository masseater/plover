import { LONGEST_COMMAND } from "@r_masseater/plover-model/limits.ts";
import {
  Array as Arr,
  Clock,
  DateTime,
  Duration,
  Effect,
  Exit,
  Number as Num,
  Option,
  Redacted,
  Result,
  Schema,
  String as Str,
  pipe,
} from "effect";
import { Base64 } from "effect/encoding";
import { HttpServerRequest, HttpServerResponse } from "effect/http";

import { markOf, runOnce } from "#/run-once/index.ts";
import type { MarksLost, Turn } from "#/run-once/index.ts";

/**
 * @hime5 plover.webhook.webhook-rules
 * @stability experimental
 */
export interface WebhookRules {
  readonly secret: Redacted.Redacted;
  readonly tolerance?: Duration.Input;
}

/**
 * @hime5 plover.webhook.webhook-notice
 * @stability experimental
 */
export interface WebhookNotice {
  readonly id: string;
  readonly body: string;
}

const taggedError = Schema.TaggedError;

class WebhookRefused extends taggedError<WebhookRefused, { readonly brand: unique symbol }>()(
  "WebhookRefused",
  { reason: Schema.Literals(["missing", "stale", "signature"]) },
  { identifier: "WebhookRefused" },
) {}

/** @hime5 plover.webhook.default-tolerance */
const DEFAULT_TOLERANCE = "5 minutes";

/** @hime5 plover.webhook.secret-prefix */
const SECRET_PREFIX = "whsec_";

/** @hime5 plover.webhook.version */
const VERSION = "v1,";

/** @hime5 plover.webhook.millis-per-second */
const MILLIS_PER_SECOND = 1000;

/**
 * @hime5 plover.webhook.hmac
 * @internal
 */
export const HMAC = { name: "HMAC", hash: "SHA-256" } as const;

const refused = (reason: WebhookRefused["reason"]): WebhookRefused =>
  WebhookRefused.make({ reason });

const headerOf =
  (request: HttpServerRequest.HttpServerRequest) =>
  (name: string): Effect.Effect<string, WebhookRefused> =>
    Option.fromNullishOr(request.headers[name]).pipe(
      Effect.fromOption,
      Effect.mapError(() => refused("missing")),
    );

const keyOf = (secret: Redacted.Redacted): Effect.Effect<CryptoKey> =>
  secret.pipe(
    Redacted.value,
    Str.replace(SECRET_PREFIX, ""),
    Base64.decode,
    Effect.fromResult,
    Effect.orDie,
    Effect.flatMap((raw) =>
      Effect.promise(() =>
        crypto.subtle.importKey("raw", Uint8Array.from(raw), HMAC, false, ["verify"]),
      ),
    ),
  );

const candidatesOf = (header: string): readonly Uint8Array[] =>
  pipe(
    Str.split(" ")(header),
    Arr.filter(Str.startsWith(VERSION)),
    Arr.filterMap((part) => Base64.decode(Str.slice(VERSION.length)(part))),
  );

const signedBy =
  (secret: Redacted.Redacted, content: string) =>
  (header: string): Effect.Effect<boolean> =>
    keyOf(secret).pipe(
      Effect.flatMap((key) => {
        const data = new TextEncoder().encode(content);
        return Effect.findFirst(candidatesOf(header), (signature) =>
          Effect.promise(() =>
            crypto.subtle.verify(HMAC.name, key, Uint8Array.from(signature), data),
          ),
        );
      }),
      Effect.map(Option.isSome),
    );

const fresh = (timestamp: string, tolerance: Duration.Input): Effect.Effect<void, WebhookRefused> =>
  Clock.currentTimeMillis.pipe(
    Effect.flatMap((now) => {
      const sent = Option.getOrElse(Num.parse(timestamp), () => Number.NaN) * MILLIS_PER_SECOND;
      const within = Math.abs(now - sent) <= Duration.toMillis(Duration.fromInputUnsafe(tolerance));
      if (within) {
        return Effect.void;
      }
      return Effect.fail(refused("stale"));
    }),
  );

const noticeOf = Effect.fnUntraced(function* noticeOf({
  secret,
  tolerance = DEFAULT_TOLERANCE,
}: WebhookRules): Effect.fn.Return<
  WebhookNotice,
  WebhookRefused,
  HttpServerRequest.HttpServerRequest
> {
  const request = yield* HttpServerRequest.HttpServerRequest;
  const header = headerOf(request);
  const id = yield* header("webhook-id");
  const timestamp = yield* header("webhook-timestamp");
  const signature = yield* header("webhook-signature");
  yield* fresh(timestamp, tolerance);
  const body = yield* request.text.pipe(Effect.mapError(() => refused("missing")));
  if (!(yield* signedBy(secret, `${id}.${timestamp}.${body}`)(signature))) {
    return yield* refused("signature");
  }
  return { id, body };
});

/** @hime5 plover.webhook.status */
const STATUS = { finished: 204, refused: 400, running: 409, unmarked: 503 } as const;

const answered = (status: number): HttpServerResponse.HttpServerResponse =>
  HttpServerResponse.empty({ status });

/** @hime5 plover.webhook.once */
const ONCE = {
  lease: Duration.fromInputUnsafe("1 minute"),
  keep: Duration.fromInputUnsafe("30 days"),
  recordOf: (exit: Exit.Exit<unknown, unknown>): Effect.Effect<Option.Option<string>> =>
    Effect.succeed(Option.liftPredicate("handled", () => Exit.isSuccess(exit))),
};

/** @hime5 plover.webhook.unmarked */
const UNMARKED = "plover could not mark a webhook as received, so it did not handle it";

/** @hime5 plover.webhook.too-long */
const TOO_LONG =
  "A webhook handler took over 30 seconds. Put the work into a queue or a workflow and return.";

const answerTo = <Failure>(
  turn: Result.Result<Turn<unknown, Failure>, MarksLost>,
): Effect.Effect<HttpServerResponse.HttpServerResponse, Failure> => {
  if (Result.isFailure(turn)) {
    return Effect.logError(UNMARKED, turn.failure).pipe(Effect.as(answered(STATUS.unmarked)));
  }
  if (turn.success.status === "started") {
    return turn.success.answer.pipe(Effect.as(answered(STATUS.finished)));
  }
  return Effect.succeed(answered(STATUS[turn.success.status]));
};

const handledOnce =
  <Failure, Needs>(
    secret: Redacted.Redacted,
    handle: (notice: WebhookNotice) => Effect.Effect<unknown, Failure, Needs>,
  ) =>
  (notice: WebhookNotice): Effect.Effect<HttpServerResponse.HttpServerResponse, Failure, Needs> => {
    const run = handle(notice).pipe(
      Effect.timeoutOrElse({
        duration: LONGEST_COMMAND,
        orElse: () => Effect.die(new Error(TOO_LONG)),
      }),
    );
    return markOf("webhook", [Redacted.value(secret), notice.id]).pipe(
      Effect.flatMap((mark) =>
        run.pipe(runOnce<unknown, Failure>({ ...ONCE, mark }), Effect.result),
      ),
      Effect.flatMap(answerTo),
    );
  };

/** @stability experimental */
export const verifiedWebhook =
  (rules: WebhookRules) =>
  <Failure, Needs>(
    handle: (notice: WebhookNotice) => Effect.Effect<unknown, Failure, Needs>,
  ): Effect.Effect<
    HttpServerResponse.HttpServerResponse,
    Failure,
    Needs | HttpServerRequest.HttpServerRequest
  > =>
    noticeOf(rules).pipe(
      Effect.matchEffect({
        onFailure: ({ reason }) =>
          Effect.logWarning("plover refused a webhook").pipe(
            Effect.annotateLogs({ reason }),
            Effect.as(HttpServerResponse.text(reason, { status: STATUS.refused })),
          ),
        onSuccess: handledOnce(rules.secret, handle),
      }),
    );

/**
 * @hime5 plover.webhook.retirement
 * @stability experimental
 */
export interface Retirement {
  readonly deprecatedAt: DateTime.DateTime;
  readonly sunsetAt: DateTime.DateTime;
  readonly link?: string;
}

const toSeconds = (date: DateTime.DateTime): number =>
  Math.floor(DateTime.toEpochMillis(date) / MILLIS_PER_SECOND);

/**
 * @stability experimental
 */
export const retiring =
  ({ deprecatedAt, sunsetAt, link }: Retirement) =>
  (response: HttpServerResponse.HttpServerResponse): HttpServerResponse.HttpServerResponse => {
    const dated = HttpServerResponse.setHeaders(response, {
      deprecation: `@${toSeconds(deprecatedAt)}`,
      sunset: DateTime.toDateUtc(sunsetAt).toUTCString(),
    });
    return Option.fromNullishOr(link).pipe(
      Option.match({
        onNone: () => dated,
        onSome: (href) => HttpServerResponse.setHeader(dated, "link", `<${href}>; rel="sunset"`),
      }),
    );
  };
