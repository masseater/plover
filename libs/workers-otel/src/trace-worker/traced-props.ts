import type { WorkerProps } from "@alchemy.run/cloudflare/Workers/Worker";
import type { ProviderError } from "alchemy/Provider";
import type { Effect } from "effect";
import { Array as Arr, Option, Order, Predicate, pipe } from "effect";

import { COMPATIBILITY_DATE } from "#/config/index.ts";

const laterDate = Order.max(Order.String);

export interface TracingOptions<Requirements = never> {
  readonly destinations?: readonly string[];
  readonly traceSampleRate?: number;
  readonly logSampleRate?: number;
  readonly tracePersist?: boolean;
  readonly demotedRate?: (
    scriptName: string,
  ) => Effect.Effect<Option.Option<number>, ProviderError, Requirements>;
}

const sampledAt = (rate: number | undefined): Readonly<{ headSamplingRate?: number }> =>
  pipe(
    Option.fromUndefinedOr(rate),
    Option.match({ onNone: () => ({}), onSome: (headSamplingRate) => ({ headSamplingRate }) }),
  );

const withDestinations =
  (added: readonly string[]) =>
  (own: readonly string[] | null | undefined): Readonly<{ destinations?: string[] }> => {
    const merged = pipe(
      Option.fromNullishOr(own),
      Option.getOrElse((): readonly string[] => []),
      Arr.appendAll(added),
      Arr.dedupe,
    );
    if (Arr.isReadonlyArrayEmpty(merged)) {
      return {};
    }
    return { destinations: merged };
  };

const isVersionOfAnotherWorker = ({ version }: WorkerProps): boolean =>
  pipe(
    Option.fromUndefinedOr(version),
    Option.exists(({ parent }) => Predicate.isNotUndefined(parent)),
  );

const optsOutOfTraces = ({ observability }: WorkerProps): boolean =>
  pipe(
    Option.fromUndefinedOr(observability),
    Option.flatMapNullishOr(({ traces }) => traces),
    Option.exists(({ enabled }) => enabled === false),
  );

const withIssues = (props: WorkerProps): WorkerProps => {
  const { observability = {} } = props;
  return {
    ...props,
    observability: { ...observability, issues: { enabled: true, ...observability.issues } },
  };
};

const withTraces =
  <Requirements>(options: TracingOptions<Requirements>) =>
  (props: WorkerProps): WorkerProps => {
    const { observability = {}, compatibility = {} } = props;
    const { logs, traces } = observability;
    const destinations = pipe(
      Option.fromNullishOr(traces),
      Option.flatMapNullishOr((own) => own.destinations),
      Option.getOrUndefined,
    );
    return {
      ...props,
      compatibility: {
        ...compatibility,
        date: laterDate(compatibility.date ?? COMPATIBILITY_DATE, COMPATIBILITY_DATE),
      },
      observability: {
        ...observability,
        enabled: true,
        logs: {
          enabled: true,
          invocationLogs: false,
          persist: true,
          ...sampledAt(options.logSampleRate),
          ...logs,
        },
        traces: {
          enabled: true,
          persist: options.tracePersist ?? true,
          ...sampledAt(options.traceSampleRate),
          ...traces,
          ...withDestinations(options.destinations ?? [])(destinations),
        },
      },
    };
  };

export const traced =
  <Requirements = never>(options: TracingOptions<Requirements> = {}) =>
  (props: WorkerProps): WorkerProps => {
    if (isVersionOfAnotherWorker(props)) {
      return props;
    }
    const issued = withIssues(props);
    if (optsOutOfTraces(props)) {
      return issued;
    }
    return withTraces(options)(issued);
  };
