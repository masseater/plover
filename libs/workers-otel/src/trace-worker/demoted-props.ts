import type { WorkerProps } from "@alchemy.run/cloudflare/Workers/Worker";
import type { ProviderError } from "alchemy/Provider";
import type { Context } from "effect";
import { Effect, Number as Num, Option, pipe } from "effect";

import type { TracingOptions } from "./traced-props.ts";

/** @hime5 workers-otel.workers-tracing-alchemy.full-rate */
const FULL_RATE = 1;

/** @hime5 workers-otel.workers-tracing-alchemy.tunable */
export type Tunable = Readonly<{ news: WorkerProps; olds?: WorkerProps | undefined }>;

/** @hime5 workers-otel.workers-tracing-alchemy.reconcilable */
export type Reconcilable = Tunable &
  Readonly<{ output?: Readonly<{ workerName: string }> | undefined }>;

/** @hime5 workers-otel.workers-tracing-alchemy.demotion */
export type Demotion = (scriptName: string) => Effect.Effect<Option.Option<number>, ProviderError>;

const lowered = (rate: number, own: number | null | undefined): number =>
  Num.min(rate, own ?? FULL_RATE);

const demotedProps = (props: WorkerProps, rate: number): WorkerProps => {
  const { observability = {} } = props;
  const { logs, traces } = observability;
  return {
    ...props,
    observability: {
      ...observability,
      ...pipe(
        Option.fromNullishOr(logs),
        Option.match({
          onNone: () => ({}),
          onSome: (own) => ({
            logs: { ...own, headSamplingRate: lowered(rate, own.headSamplingRate) },
          }),
        }),
      ),
      ...pipe(
        Option.fromNullishOr(traces),
        Option.match({
          onNone: () => ({}),
          onSome: (own) => ({
            traces: { ...own, headSamplingRate: lowered(rate, own.headSamplingRate) },
          }),
        }),
      ),
    },
  };
};

export const demotedInput =
  (demotion: Demotion) =>
  <Input extends Reconcilable>(input: Input): Effect.Effect<Input, ProviderError> =>
    pipe(
      Option.fromUndefinedOr(input.output),
      Option.match({
        onNone: () => Effect.succeed(input),
        onSome: ({ workerName }) =>
          demotion(workerName).pipe(
            Effect.map(
              Option.match({
                onNone: () => input,
                onSome: (rate) => ({ ...input, news: demotedProps(input.news, rate) }),
              }),
            ),
          ),
      }),
    );

const notDemoted: Demotion = () => Effect.succeedNone;

export const demotionIn =
  <Requirements>(options: TracingOptions<Requirements>) =>
  (context: Context.Context<Requirements>): Demotion =>
    pipe(
      Option.fromUndefinedOr(options.demotedRate),
      Option.match({
        onNone: () => notDemoted,
        onSome:
          (demotedRate): Demotion =>
          (scriptName) =>
            demotedRate(scriptName).pipe(Effect.provideContext(context)),
      }),
    );
