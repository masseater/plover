import { State } from "alchemy/State";
import type { StateService } from "alchemy/State";
import { Array as Arr, Effect, Option, Predicate } from "effect";

/** @hime5 cloudflare-site.owner-stack.prod */
const PROD = "prod";

/** @hime5 cloudflare-site.owner-stack.slide-index */
const SLIDE_INDEX = "DeckSearchIndex";

/** @hime5 cloudflare-site.owner-stack.stack-ref */
export type StackRef = Readonly<{ stack: string; stage: string }>;

const holdsSlideIndex =
  (state: Readonly<StateService>) =>
  (stack: string): Effect.Effect<boolean> =>
    state
      .get({ stack, stage: PROD, fqn: SLIDE_INDEX })
      .pipe(Effect.map(Predicate.isNotUndefined), Effect.orDie);

const holdersOf = (state: Readonly<StateService>): Effect.Effect<readonly string[]> =>
  state.listStacks().pipe(
    Effect.orDie,
    Effect.flatMap((stacks) =>
      Effect.filter(stacks, holdsSlideIndex(state), { concurrency: "unbounded" }),
    ),
  );

const onlyHolder = (holders: readonly string[]): Effect.Effect<StackRef> =>
  Arr.match(holders, {
    onEmpty: () => Effect.die(new Error(`No stack holds ${SLIDE_INDEX} at ${PROD}`)),
    onNonEmpty: ([stack, ...rest]) =>
      Arr.match(rest, {
        onEmpty: () => Effect.succeed({ stack, stage: PROD }),
        onNonEmpty: () =>
          Effect.die(new Error(`${String(holders.length)} stacks hold ${SLIDE_INDEX}`)),
      }),
  });

const stateOf = Option.match({
  onNone: (): Effect.Effect<StateService> => Effect.die(new Error("The stack has no state store")),
  onSome: (state: Effect.Effect<StateService>) => state,
});

/** @hime5 cloudflare-site.owner-stack.owner-stack */
export const ownerStack: Effect.Effect<StackRef> = Effect.serviceOption(State).pipe(
  Effect.flatMap(stateOf),
  Effect.flatMap(holdersOf),
  Effect.flatMap(onlyHolder),
);
