import { Effect, Function as Fn, Stream } from "effect";
import { AtomRegistry } from "effect/reactivity";
import type { Atom } from "effect/reactivity";
import { Subscription } from "effect/ui";

/** @hime5 plover.subscribe.first-argument-is-atom */
const FIRST_ARGUMENT_IS_ATOM = 3;

/** @stability experimental */
export const subscribe: {
  <Value, Msg>(
    name: string,
    toMessage: (value: Value) => Msg,
  ): (atom: Atom.Atom<Value>) => Subscription.Subscription<Msg, AtomRegistry.AtomRegistry>;
  <Value, Msg>(
    atom: Atom.Atom<Value>,
    name: string,
    toMessage: (value: Value) => Msg,
  ): Subscription.Subscription<Msg, AtomRegistry.AtomRegistry>;
} = Fn.dual(
  FIRST_ARGUMENT_IS_ATOM,
  <Value, Msg>(
    atom: Atom.Atom<Value>,
    name: string,
    toMessage: (value: Value) => Msg,
  ): Subscription.Subscription<Msg, AtomRegistry.AtomRegistry> =>
    AtomRegistry.AtomRegistry.pipe(
      Effect.map((registry) => AtomRegistry.toStream(registry, atom)),
      Stream.unwrap,
      Stream.map(toMessage),
      (stream) => Subscription.make(name, stream),
    ),
);
