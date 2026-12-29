import { rpcPath } from "@r_masseater/plover-model/framework-paths";
import { RefusedCall } from "@r_masseater/plover-model/server-failures";
import { Array as Arr, Effect, Option, Schema, Stream, String as Str, pipe } from "effect";
import type { Response } from "miniflare";

import { PROBLEM_TYPE, urlAt } from "./service-calls.ts";
import type { Answer, Ask, Call, Sent, Service, Target } from "./service-calls.ts";

/** @hime5 plover.harness.stream-calls.lines-type */
const LINES_TYPE = "application/x-ndjson";

/** @hime5 plover.harness.stream-calls.line-end */
const LINE_END = "\n";

/** @hime5 plover.harness.stream-calls.first-message */
const FIRST_MESSAGE = "5 seconds";

/** @hime5 plover.harness.stream-calls.succeeded */
const SUCCEEDED = 200;

/** @hime5 plover.harness.stream-calls.unreadable */
const UNREADABLE = 400;

/** @hime5 plover.harness.stream-calls.died */
const DIED = 500;

/** @hime5 plover.harness.stream-calls.hidden-defects */
const HIDDEN_DEFECTS = ["Internal server error", "Failed to encode response"] as const;

/** @hime5 plover.harness.stream-calls.reason */
const Reason = Schema.Struct({ defect: Schema.optionalKey(Schema.Unknown) });

/** @hime5 plover.harness.stream-calls.failed-exit */
const FailedExit = Schema.Struct({
  exit: Schema.Struct({ cause: Schema.Array(Reason) }),
});

const readExit = Schema.decodeUnknownOption(Schema.fromJsonString(FailedExit));

const encodeText = Schema.encodeUnknownEffect(Schema.fromJsonString(Schema.Unknown));

const isHidden = (defect: unknown): boolean =>
  Schema.is(Schema.String)(defect) &&
  pipe(
    HIDDEN_DEFECTS,
    Arr.some((start) => pipe(defect, Str.startsWith(start))),
  );

const statusOf = (defect: unknown): number => {
  if (Schema.is(RefusedCall)(defect)) {
    return defect.status;
  }
  if (isHidden(defect)) {
    return DIED;
  }
  return UNREADABLE;
};

const defectIn = (line: string): Option.Option<unknown> =>
  pipe(
    readExit(line),
    Option.flatMap(({ exit }) =>
      pipe(
        exit.cause,
        Arr.findFirst(({ defect }) => Option.fromUndefinedOr(defect)),
      ),
    ),
  );

const answerIn = (line: string): Answer =>
  Option.match(defectIn(line), {
    onNone: () => ({ status: SUCCEEDED, type: LINES_TYPE, body: line }),
    onSome: (defect) => ({ status: statusOf(defect), type: PROBLEM_TYPE, body: line }),
  });

const firstLine = (answer: Response): Effect.Effect<string> =>
  Option.match(Option.fromNullOr(answer.body), {
    onNone: () => Effect.succeed(""),
    onSome: (body) =>
      Stream.fromAsyncIterable(body, String).pipe(
        Stream.decodeText,
        Stream.splitLines,
        Stream.runHead,
        Effect.orDie,
        Effect.timeoutOption(FIRST_MESSAGE),
        Effect.map(Option.flatten),
        Effect.map(Option.getOrElse(() => "")),
      ),
  });

const sentOf = (target: Target, service: Service, call: Call): Effect.Effect<Sent> =>
  Effect.gen(function* sent() {
    const payload = yield* Schema.decodeEffect(Schema.fromJsonString(Schema.Unknown))(call.args);
    const message = { _tag: "Request", id: "1", tag: service.key, payload, headers: [] };
    const line = yield* encodeText(message);
    return {
      url: urlAt(target.origin, rpcPath(target.base), call.host),
      init: {
        method: "POST",
        headers: { "content-type": LINES_TYPE, host: call.host, ...call.headers },
        body: `${line}${LINE_END}`,
      },
    };
  }).pipe(Effect.orDie);

/** @internal */
export const streamedBy =
  (target: Target): Ask =>
  (service, call) =>
    Effect.gen(function* streamed() {
      const { url, init } = yield* sentOf(target, service, call);
      const answer = yield* Effect.promise(() => target.miniflare.dispatchFetch(url, init));
      if (!answer.ok) {
        const body = yield* Effect.promise(() => answer.text());
        return { status: answer.status, type: answer.headers.get("content-type") ?? "", body };
      }
      return yield* firstLine(answer).pipe(Effect.map(answerIn));
    });
