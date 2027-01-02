import { Boolean as Bool, Option, Record as Rec, pipe } from "effect";
import { View } from "effect/ui";

const markedWith = <Name extends string, Mark>(
  given: Readonly<Record<Name, boolean | undefined>>,
  mark: Mark,
): Readonly<Record<Name, Mark | undefined>> =>
  pipe(
    given,
    Rec.map((shown: boolean | undefined) =>
      pipe(
        Option.liftPredicate(mark, () => shown === true),
        Option.getOrUndefined,
      ),
    ),
  );

/** @internal */
export const flags = <Name extends string>(
  given: Readonly<Record<Name, boolean | undefined>>,
): Readonly<Record<Name, "" | undefined>> => markedWith(given, "");

/** @internal */
export const spoken = <Name extends string>(
  given: Readonly<Record<Name, boolean | undefined>>,
): Readonly<Record<Name, "true" | undefined>> => markedWith(given, "true");

/** @internal */
export const when = <const Attributes extends object>(
  shown: boolean,
  attributes: Attributes,
): Partial<Attributes> =>
  Bool.match(shown, { onFalse: (): Partial<Attributes> => ({}), onTrue: () => attributes });

/** @internal */
export const sends =
  <Message>(wanted: boolean, message: Message): (() => Message | undefined) =>
  () =>
    pipe(
      Option.liftPredicate(message, () => wanted),
      Option.getOrUndefined,
    );

/** @internal */
export const truth = (holds: boolean): "true" | "false" =>
  Bool.match(holds, { onFalse: () => "false" as const, onTrue: () => "true" as const });

/** @internal */
export const only = <const Value>(shown: boolean, value: Value): Option.Option<Value> =>
  Option.liftPredicate(value, () => shown);

/** @internal */
export const shownWhen = <Tag extends string>(
  shown: boolean,
  part: View.Part<Tag, []>,
): View.OptionalPart<Tag, []> =>
  View.wrapPart(
    part,
    <Builder extends View.PartTarget<Tag>>(
      element: Builder,
    ): ReturnType<Builder["attr"]> | undefined => {
      const applied = part(element);
      if (shown) {
        return applied;
      }
      return Option.getOrUndefined(only(false, applied));
    },
  );
