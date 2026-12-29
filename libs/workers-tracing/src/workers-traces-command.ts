import { reportFindings } from "@r_masseater/node-repo/findings";
import {
  Array as Arr,
  Config,
  Console,
  Duration,
  Effect,
  Option,
  Predicate,
  Schedule,
  pipe,
} from "effect";
import { Command, Flag } from "effect/cli";
import { HttpClient } from "effect/http";

import type { Answer } from "#/query-telemetry/index.ts";
import { render } from "#/span/index.ts";
import { NOTHING_SENT, check, send } from "#/verify-spans/index.ts";
import type { MissingSpans } from "#/verify-spans/index.ts";

type Findings = Parameters<typeof reportFindings>[0]["findings"];

/** @hime5 workers-tracing.workers-traces-command.default-minutes */
const DEFAULT_MINUTES = 15;

/** @hime5 workers-tracing.workers-traces-command.default-limit */
const DEFAULT_LIMIT = 500;

/** @hime5 workers-tracing.workers-traces-command.default-wait-seconds */
const DEFAULT_WAIT_SECONDS = 0;

/** @hime5 workers-tracing.workers-traces-command.retry-seconds */
const RETRY_SECONDS = 10;

/** @hime5 workers-tracing.workers-traces-command.fewest-expected */
const FEWEST_EXPECTED = 0;

/** @hime5 workers-tracing.workers-traces-command.retry-interval */
const retryInterval = Schedule.spaced(Duration.seconds(RETRY_SECONDS));

const retryFor = (seconds: number): Schedule.Schedule<number> =>
  retryInterval.pipe(Schedule.upTo({ duration: Duration.seconds(seconds) }));

const isPassing = Predicate.or(Predicate.isTagged("MissingSpans"), HttpClient.isTransientError);

const cutNote = (limit: number): string =>
  `the API returned ${String(limit)} events, the most that --limit asks for, so others were left out; add --service or raise --limit`;

const messageOf = (name: string, limit: number, isCut: boolean): string => {
  if (isCut) {
    return `Missing span: ${name} (${cutNote(limit)})`;
  }
  return `Missing span: ${name}`;
};

const findingsOf = (
  { file, limit }: Readonly<{ file: string; limit: number }>,
  { missing, isCut }: MissingSpans,
): Findings =>
  pipe(
    missing,
    Arr.map((name) => ({
      rule: "workers-traces/missing-span",
      file,
      message: messageOf(name, limit, isCut),
    })),
  );

const printed = Effect.fn(function* printed({ spans, isCut }: Answer, limit: number) {
  yield* Console.log(render(spans));
  if (isCut) {
    yield* Console.error(`Not every span is shown: ${cutNote(limit)}`);
  }
});

/** @hime5 workers-tracing.workers-traces-command.account-config */
const accountConfig = Config.String("CLOUDFLARE_ACCOUNT_ID");

/**
 * @hime5 workers-tracing.workers-traces-command.command
 * @internal
 */
export const command = Command.make(
  "workers-traces",
  {
    account: Flag.String("account").pipe(
      Flag.withFallbackConfig(accountConfig),
      Flag.withDescription("Cloudflare account ID"),
    ),
    service: Flag.String("service").pipe(
      Flag.optional,
      Flag.withDescription("Show only the spans of this Worker"),
    ),
    minutes: Flag.Int("minutes").pipe(
      Flag.withDefault(DEFAULT_MINUTES),
      Flag.withDescription("How far back to look"),
    ),
    limit: Flag.Int("limit").pipe(
      Flag.withDefault(DEFAULT_LIMIT),
      Flag.withDescription("Most spans to read"),
    ),
    request: Flag.String("request").pipe(
      Flag.optional,
      Flag.withDescription("Send a GET to this URL first and look only at the trace it starts"),
    ),
    expect: Flag.String("expect").pipe(
      Flag.between(FEWEST_EXPECTED, Number.POSITIVE_INFINITY),
      Flag.withDescription("Span name that must be present; fails when any is missing"),
    ),
    wait: Flag.Int("wait").pipe(
      Flag.withDefault(DEFAULT_WAIT_SECONDS),
      Flag.withDescription(
        "Seconds to keep retrying until every expected span arrives, also when the API fails for a moment",
      ),
    ),
  },
  ({ expect, wait, request, ...options }) =>
    Effect.gen(function* run() {
      const sent = yield* Option.match(request, {
        onNone: () => Effect.succeed(NOTHING_SENT),
        onSome: send,
      });
      const file = Option.getOrElse(request, () =>
        Option.getOrElse(options.service, () => options.account),
      );
      const findings = yield* check(options, sent, expect).pipe(
        Effect.retry({ schedule: retryFor(wait), while: isPassing }),
        Effect.flatMap((answer) => printed(answer, options.limit)),
        Effect.as<Findings>([]),
        Effect.catchTag("MissingSpans", (failure) =>
          Effect.succeed(findingsOf({ file, limit: options.limit }, failure)),
        ),
      );
      yield* reportFindings({ findings });
    }),
);
