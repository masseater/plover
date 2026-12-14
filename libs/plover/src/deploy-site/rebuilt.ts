import { resolveBuildEnv } from "@alchemy.run/cloudflare/Workers/BuildEnv";
import { getCompatibility } from "@alchemy.run/cloudflare/Workers/Compatibility";
import { makeSourceContext, resolveSource } from "@alchemy.run/cloudflare/Workers/Source";
import type { SourceContext, SourceServices } from "@alchemy.run/cloudflare/Workers/Source";
import { dotAlchemyDirectory } from "alchemy/AlchemyContext";
import { Stack } from "alchemy/Stack";
import { Array as Arr, Effect, Option, String as Str, pipe } from "effect";

import type { ClientSourceMapsProps } from "./client-source-maps.ts";
import { SourceMapsFailure } from "./client-source-maps.ts";

/** @hime5 plover.rebuilt.fqn-separator */
const FQN_SEPARATOR = "/";

/** @hime5 plover.rebuilt.none */
const NONE = "none";

/** @hime5 plover.rebuilt.own-id */
const OWN_ID = 1;

const workerFqn = (fqn: string, workerId: string): string =>
  pipe(
    Str.split(FQN_SEPARATOR)(fqn),
    Arr.dropRight(OWN_ID),
    Arr.append(workerId),
    Arr.join(FQN_SEPARATOR),
  );

const selfUrlOf = (url: string | undefined): Readonly<{ selfUrl?: string }> =>
  Option.match(Option.fromUndefinedOr(url), {
    onNone: () => ({}),
    onSome: (selfUrl) => ({ selfUrl }),
  });

const contextOf = (
  input: ClientSourceMapsProps,
  fqn: string,
): Effect.Effect<SourceContext, never, Stack> =>
  Effect.gen(function* context() {
    const stack = yield* Stack;
    const dotAlchemy = yield* dotAlchemyDirectory;
    const { props, worker } = input;
    const env = yield* resolveBuildEnv(props.env, worker.url);
    return makeSourceContext({
      dotAlchemy,
      id: worker.id,
      fqn: workerFqn(fqn, worker.id),
      workerName: worker.name,
      props: { ...props, env: { ...props.env, ...env } },
      compatibility: getCompatibility(props),
      stack: { name: stack.name, stage: stack.stage },
      ...selfUrlOf(worker.url),
    });
  });

const named = (value: string | undefined): string =>
  Option.getOrElse(Option.fromUndefinedOr(value), () => NONE);

const sameAssets = (
  input: ClientSourceMapsProps,
  built: string | undefined,
): Effect.Effect<void, SourceMapsFailure> => {
  if (built === input.worker.assets) {
    return Effect.void;
  }
  return Effect.fail(
    SourceMapsFailure.make({
      message: `Rebuilding ${input.worker.name} for its source maps gave assets ${named(built)}, but version ${named(input.worker.versionId)} serves ${named(input.worker.assets)}, so its maps would not fit the frames of the browser.`,
    }),
  );
};

const builtAssets = (
  input: ClientSourceMapsProps,
  fqn: string,
): Effect.Effect<string | undefined, SourceMapsFailure, SourceServices | Stack> =>
  Effect.gen(function* build() {
    const source = yield* resolveSource(input.props);
    const context = yield* contextOf(input, fqn);
    const built = yield* source.build(context);
    return Option.fromUndefinedOr(built.assets).pipe(
      Option.map(({ hash }) => hash),
      Option.getOrUndefined,
    );
  }).pipe(
    Effect.mapError((failure) =>
      SourceMapsFailure.make({
        message: `Could not rebuild ${input.worker.name} for its source maps: ${failure.message}`,
      }),
    ),
  );

/** @internal */
export const rebuilt = (
  input: ClientSourceMapsProps,
  fqn: string,
): Effect.Effect<void, SourceMapsFailure, SourceServices | Stack> =>
  builtAssets(input, fqn).pipe(Effect.flatMap((built) => sameAssets(input, built)));
