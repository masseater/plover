import { Array as Arr, Option, Predicate, Record as Rec, Schema, pipe } from "effect";

/**
 * @hime5 plover-todo.telemetry.test.support.vitals
 * @internal
 */
export const VITALS = ["ttfb", "fcp", "lcp", "inp", "cls"];

/** @hime5 plover-todo.telemetry.test.support.line */
const Line = Schema.Struct({
  message: Schema.String,
  annotations: Schema.Record(Schema.String, Schema.Unknown),
});

/** @internal */
export type Annotations = (typeof Line.Type)["annotations"];

/** @internal */
export const decodeLine = Schema.decodeUnknownOption(Schema.fromJsonString(Line));

const decodeAttributes = Schema.decodeUnknownOption(Schema.Record(Schema.String, Schema.Unknown));

const attributeOf =
  (key: string) =>
  (annotations: Annotations): Option.Option<unknown> =>
    pipe(
      decodeAttributes(annotations["attributes"]),
      Option.flatMap((attributes) => Rec.get(attributes, key)),
    );

/** @internal */
export const hasAttribute =
  (key: string, value: unknown) =>
  (annotations: Annotations): boolean =>
    pipe(
      attributeOf(key)(annotations),
      Option.exists((found) => found === value),
    );

/**
 * @hime5 plover-todo.telemetry.test.support.command
 * @internal
 */
export const COMMAND = {
  scope: "effect",
  attributes: { path: "/Plover/TodosPage[page]", message: "ClickedAdd" },
};

/**
 * @hime5 plover-todo.telemetry.test.support.every-vital
 * @internal
 */
export const EVERY_VITAL = pipe(
  VITALS,
  Arr.map(() => true),
);

const isCount =
  (key: string) =>
  (annotations: Annotations): boolean =>
    pipe(attributeOf(key)(annotations), Option.exists(Predicate.isNumber));

/** @internal */
export const measured = ({
  vitals,
  hydrated,
  hidden,
}: Readonly<{
  vitals: readonly Annotations[];
  hydrated: Annotations;
  hidden: Annotations;
}>): Readonly<{
  attributed: readonly boolean[];
  sized: boolean;
  device: boolean;
  dwell: boolean;
}> => ({
  attributed: pipe(
    vitals,
    Arr.map((vital) => Predicate.isString(vital["body"])),
  ),
  sized: isCount("plover.ssr.state_bytes")(hydrated),
  device:
    isCount("browser.viewport.width")(hydrated) && isCount("browser.hardware_concurrency")(hidden),
  dwell: isCount("browser.page.visible_duration")(hidden),
});
