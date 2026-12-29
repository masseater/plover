import { fileURLToPath } from "node:url";

import { Array as Arr, Option, Predicate, Record as Rec, pipe } from "effect";

/** @hime5 workers-otel.lapse-config.sdk */
const SDK = fileURLToPath(import.meta.resolve("@r_masseater/workers-otel/lapse/sdk"));

/** @hime5 workers-otel.lapse-config.otel-env */
const OTEL_ENV: string[] = ["OTEL_*"];

export const configOf = (endpoint: Option.Option<string>): Readonly<Record<string, unknown>> =>
  Option.match(endpoint, {
    onNone: () => ({}),
    onSome: () => ({
      test: { experimental: { openTelemetry: { enabled: true, sdkPath: SDK } } },
    }),
  });

/** @hime5 workers-otel.lapse-config.fields */
type Fields = Readonly<Record<string, unknown>>;

const recordOr = (value: unknown): Fields =>
  Option.getOrElse(Option.liftPredicate(value, Predicate.isObject), () => ({}));

const listOr = (value: unknown): readonly unknown[] => {
  if (Arr.isArray(value)) {
    return value;
  }
  return [];
};

const taskSeeingOtel = (task: unknown): unknown => {
  if (Predicate.isString(task) || Arr.isArray(task)) {
    return { command: task, cache: { untrackedEnv: OTEL_ENV } };
  }
  const { cache, ...rest } = recordOr(task);
  if (cache === false) {
    return task;
  }
  const settings = recordOr(cache);
  const untrackedEnv = Arr.dedupe([...listOr(settings["untrackedEnv"]), ...OTEL_ENV]);
  return { ...rest, cache: { ...settings, untrackedEnv } };
};

export const withOtelEnv = <const Config extends { readonly run?: unknown }>(
  config: Config,
): Config => {
  const run = recordOr(config.run);
  const tasks = recordOr(run["tasks"]);
  return pipe(
    Rec.get(tasks, "test"),
    Option.map(taskSeeingOtel),
    Option.match({
      onNone: () => config,
      onSome: (test) => ({ ...config, run: { ...run, tasks: { ...tasks, test } } }),
    }),
  );
};
