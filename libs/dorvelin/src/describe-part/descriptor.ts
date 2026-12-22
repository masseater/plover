import { Array as Arr, Option, Predicate, Record as Rec, Result, Schema, pipe } from "effect";

import type { AgentAction, AgentDoor, AgentFace } from "./exchange.ts";

/**
 * @hime5 dorvelin.describe-part.tagged
 * @internal
 */
export interface Tagged {
  readonly _tag: string;
}

/**
 * @hime5 dorvelin.describe-part.part-action
 * @stability experimental
 */
export interface PartAction<Props, Event> {
  readonly about: string;
  readonly takes: Option.Option<Schema.Top>;
  readonly sets: boolean;
  readonly request: (
    props: Props,
    value: unknown,
    element: Element,
  ) => Result.Result<Requested<Event>, string>;
}

/**
 * @hime5 dorvelin.describe-part.requested
 * @stability experimental
 */
export type Requested<Event> =
  | { readonly tag: "event"; readonly event: Event }
  | { readonly tag: "performed" };

/**
 * @hime5 dorvelin.describe-part.descriptor
 * @stability experimental
 */
export interface PartDescriptor<Props, Event> {
  readonly kind: string;
  readonly anchors: readonly string[];
  readonly items?: readonly string[];
  readonly option?: (props: Props) => string;
  readonly face: (props: Props, element: Element) => AgentFace;
  readonly actions: Readonly<Record<string, PartAction<Props, Event>>>;
  readonly doors?: (props: Props, element: Element) => readonly AgentDoor[];
}

/** @hime5 dorvelin.describe-part.event-of */
type EventFrom<Props, Value, Event> = (
  props: Props,
  value: Value,
) => Event | Result.Result<Event, string>;

const resultOf = <Event>(
  made: Event | Result.Result<Event, string>,
): Result.Result<Requested<Event>, string> => {
  if (Result.isResult(made)) {
    return pipe(
      made,
      Result.map((event) => ({ tag: "event", event })),
    );
  }
  return Result.succeed({ tag: "event", event: made });
};

const decoded = <Value>(
  schema: Schema.Codec<Value, unknown>,
  value: unknown,
): Result.Result<Value, string> =>
  pipe(Schema.decodeUnknownResult(schema)(value), Result.mapError(String));

/** @stability experimental */
export const takes = <Props, Value, Event>(
  about: string,
  schema: Schema.Codec<Value, unknown>,
  event: EventFrom<Props, Value, Event>,
): PartAction<Props, Event> => ({
  about,
  takes: Option.some(schema),
  sets: false,
  request: (props, value) =>
    pipe(
      decoded(schema, value),
      Result.flatMap((given) => resultOf(event(props, given))),
    ),
});

/** @stability experimental */
export const sets = <Props, Value, Event>(
  about: string,
  schema: Schema.Codec<Value, unknown>,
  event: EventFrom<Props, Value, Event>,
): PartAction<Props, Event> => ({ ...takes(about, schema, event), sets: true });

/** @stability experimental */
export const does = <Props, Event>(
  about: string,
  event: (props: Props) => Event | Result.Result<Event, string>,
): PartAction<Props, Event> => ({
  about,
  takes: Option.none(),
  sets: false,
  request: (props) => resultOf(event(props)),
});

/** @stability experimental */
export const performs = <Value>(
  about: string,
  schema: Schema.Codec<Value, unknown>,
  perform: (element: Element, value: Value) => Result.Result<unknown, string>,
): PartAction<unknown, never> => ({
  about,
  takes: Option.some(schema),
  sets: false,
  request: (_props, value, element) =>
    pipe(
      decoded(schema, value),
      Result.flatMap((given) => perform(element, given)),
      Result.map(() => ({ tag: "performed" })),
    ),
});

/** @internal */
export const actionsOf = <Props, Event>(
  descriptor: PartDescriptor<Props, Event>,
): readonly AgentAction[] =>
  pipe(
    Rec.toEntries(descriptor.actions),
    Arr.map(([name, action]) => ({
      name,
      about: action.about,
      sets: action.sets,
      takes: pipe(
        action.takes,
        Option.map((schema) => Schema.toJsonSchemaDocument(schema).schema),
        Option.getOrUndefined,
      ),
    })),
  );

/** @internal */
export const tagOf = (event: unknown): string => {
  if (Predicate.hasProperty(event, "_tag")) {
    const { _tag: tag } = event;
    return String(tag);
  }
  return "Event";
};
