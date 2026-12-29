import { Console, Effect, Option, Record as Rec, Schema, pipe } from "effect";

import { redactValue } from "#/redact/index.ts";

/** @hime5 cloudflare-logs.print-json.encode-json */
const encodeJson = Schema.encodeEffect(Schema.fromJsonString(Schema.Unknown));

/** @hime5 cloudflare-logs.print-json.json */
export type Json = Readonly<Record<string, unknown>>;

/** @internal */
export const present = (key: string, value: Option.Option<unknown>): Json =>
  Option.match(value, { onNone: () => ({}), onSome: (found) => ({ [key]: found }) });

/** @internal */
export const printJson = (
  value: object,
  verbatim: Json = {},
): Effect.Effect<void, Schema.SchemaError> =>
  encodeJson({ ...pipe({ ...value }, Rec.map(redactValue)), ...verbatim }).pipe(
    Effect.flatMap((json) => Console.log(json)),
  );
