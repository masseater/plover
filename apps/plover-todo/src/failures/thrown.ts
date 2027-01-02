import type { Predicate } from "effect";
import { Effect, Option } from "effect";
import { Command, Component } from "effect/ui";

/** @hime5 plover-todo.thrown.todo */
interface Todo {
  readonly meta: { readonly tag: string };
}

/** @hime5 plover-todo.thrown.lost */
const LOST = Option.getOrUndefined(Option.none<Todo>());

/** @hime5 plover-todo.thrown.rounds */
const rounds = { next: 0 };

const later = (fail: () => void): Effect.Effect<Component.Noop> =>
  Effect.sync(() => {
    globalThis.queueMicrotask(fail);
  }).pipe(Effect.as(Component.noop));

const isLost: Predicate.Refinement<unknown, Todo> = (todo): todo is Todo => todo === LOST;

const tagOf = function tagOf(this: Todo): string {
  return this.meta.tag;
};

/**
 * @hime5 plover-todo.thrown.throw-type-error
 * @stability experimental
 */
export const ThrowTypeError = Command.make("failures/ThrowTypeError", {}, () =>
  later(() => {
    if (isLost(LOST)) {
      tagOf.call(LOST);
    }
  }),
);

/**
 * @hime5 plover-todo.thrown.throw-with-id
 * @stability experimental
 */
export const ThrowWithId = Command.make("failures/ThrowWithId", {}, () =>
  later(() => {
    rounds.next += 1;
    throw new Error(`todo ${String(rounds.next)} is gone`);
  }),
);

/**
 * @hime5 plover-todo.thrown.die-in-browser
 * @stability experimental
 */
export const DieInBrowser = Command.make("failures/DieInBrowser", {}, () =>
  Effect.die(new Error("the browser command died")),
);
