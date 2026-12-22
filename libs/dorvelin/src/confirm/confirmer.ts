import {
  Array as Arr,
  Context,
  Deferred,
  Effect,
  Layer,
  Option,
  Schema,
  Stream,
  SubscriptionRef,
  pipe,
} from "effect";
import { Component } from "effect/ui";

import { ONE, ZERO } from "#/numbers.ts";

import { AnswerQuestion } from "./answer-question.ts";

/**
 * @hime5 dorvelin.confirm.question
 * @stability experimental
 */
export const Question = Schema.Struct({
  title: Schema.String,
  description: Schema.optional(Schema.String),
  confirm: Schema.optional(Schema.String),
  cancel: Schema.optional(Schema.String),
  destructive: Schema.optional(Schema.Boolean),
});

/**
 * @hime5 dorvelin.confirm.asked-question
 * @internal
 */
export const AskedQuestion = Schema.Struct({ ...Question.fields, id: Schema.String });

type Asked = typeof AskedQuestion.Type;

/** @hime5 dorvelin.confirm.waiting */
interface Waiting {
  readonly question: Asked;
  readonly answer: Deferred.Deferred<boolean>;
}

/** @hime5 dorvelin.confirm.waiting-list */
interface WaitingList {
  readonly count: number;
  readonly waiting: readonly Waiting[];
}

/** @hime5 dorvelin.confirm.nobody-waits */
const NOBODY: WaitingList = { count: ZERO, waiting: [] };

const joined = (
  { count, waiting }: WaitingList,
  question: typeof Question.Type,
  answer: Deferred.Deferred<boolean>,
): WaitingList => {
  const next = { question: { ...question, id: String(count + ONE) }, answer };
  return { count: count + ONE, waiting: [...waiting, next] };
};

const left = ({ count, waiting }: WaitingList, id: string): WaitingList => ({
  count,
  waiting: pipe(
    waiting,
    Arr.filter(({ question }) => question.id !== id),
  ),
});

const questionsIn = ({ waiting }: WaitingList): readonly Asked[] =>
  pipe(
    waiting,
    Arr.map(({ question }) => question),
  );

/**
 * @hime5 dorvelin.confirm.confirmer
 * @stability experimental
 */
export class Confirmer extends Context.Service<
  Confirmer,
  {
    readonly ask: (question: typeof Question.Type) => Effect.Effect<boolean>;
    readonly answer: (id: string, confirmed: boolean) => Effect.Effect<void>;
    readonly waiting: Stream.Stream<readonly Asked[]>;
  }
>()("@r_masseater/dorvelin/confirm/confirmer") {}

/** @hime5 dorvelin.confirm.waiting-room */
const waitingRoom = Layer.effect(
  Confirmer,
  Effect.gen(function* confirming() {
    const list = yield* SubscriptionRef.make(NOBODY);
    const answer = (id: string, confirmed: boolean): Effect.Effect<void> =>
      pipe(
        SubscriptionRef.get(list),
        Effect.flatMap(({ waiting }) =>
          pipe(
            waiting,
            Arr.findFirst(({ question }) => question.id === id),
            Option.match({
              onNone: () => Effect.void,
              onSome: (asked) => Deferred.succeed(asked.answer, confirmed),
            }),
          ),
        ),
        Effect.asVoid,
      );
    const ask = (question: typeof Question.Type): Effect.Effect<boolean> =>
      Effect.gen(function* asking() {
        const answered = yield* Deferred.make<boolean>();
        const { count } = yield* SubscriptionRef.updateAndGet(list, (held) =>
          joined(held, question, answered),
        );
        const leave = SubscriptionRef.update(list, (held) => left(held, String(count)));
        return yield* pipe(Deferred.await(answered), Effect.ensuring(leave));
      });
    const waiting = pipe(SubscriptionRef.changes(list), Stream.map(questionsIn));
    return Confirmer.of({ ask, answer, waiting });
  }),
);

/**
 * @hime5 dorvelin.confirm.confirmer-layer
 * @stability experimental
 */
export const confirmerLayer = pipe(
  AnswerQuestion.toLayer(
    Effect.gen(function* answering() {
      const confirmer = yield* Confirmer;
      return ({ id, confirmed }): Effect.Effect<Component.Noop> =>
        pipe(confirmer.answer(id, confirmed), Effect.as(Component.noop));
    }),
  ),
  Layer.provideMerge(waitingRoom),
);
