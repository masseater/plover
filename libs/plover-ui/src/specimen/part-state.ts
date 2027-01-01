import { cropSchema, textSegmentSchema, uncropped } from "@r_masseater/dorvelin";
import { DateTime, Option, Redacted, Schema, Struct } from "effect";
import { UiSchema } from "effect/ui";
import type { Router, View } from "effect/ui";
import type { Html } from "effect/ui/html";

/** @hime5 plover.specimen.stay */
const Stay = Schema.Struct({
  start: Schema.DateTimeUtcFromString,
  end: Schema.DateTimeUtcFromString,
});

/** @hime5 plover.specimen.texts */
const Texts = Schema.Array(Schema.String);

/** @hime5 plover.specimen.written */
const Written = Schema.Array(textSegmentSchema());

/**
 * @hime5 plover.specimen.state
 * @internal
 */
export const PartState = Schema.Struct({
  agreed: Schema.Boolean,
  alerts: Schema.Boolean,
  format: Schema.String,
  story: Schema.String,
  tab: Schema.String,
  title: Schema.String,
  checked: Texts,
  color: Schema.String,
  colors: Texts,
  command: Schema.String,
  commandPath: Texts,
  crop: cropSchema(),
  expanded: Texts,
  month: Schema.DateTimeUtcFromString,
  note: Schema.String,
  open: Schema.String,
  owner: Texts,
  page: Schema.Finite,
  password: Schema.Redacted(Schema.String),
  playing: Schema.Boolean,
  reply: Written,
  sizes: Schema.Array(Schema.Finite),
  slide: Schema.Finite,
  span: Schema.String,
  spans: Texts,
  stars: Schema.NullOr(Schema.Finite),
  starts: Schema.NullOr(Schema.DateTimeUtcFromString),
  stay: Schema.NullOr(Stay),
  step: Schema.String,
  view: Schema.String,
});

/** @internal */
export type State = typeof PartState.Type;

/**
 * @hime5 plover.specimen.message
 * @internal
 */
export const PartMessage = UiSchema.TaggedEnum({
  Changed: { patch: PartState.mapFields(Struct.map(Schema.optionalKey)) },
});

/** @internal */
export type Message = typeof PartMessage.Type;

/** @internal */
export const set = (patch: Partial<State>): Message => PartMessage.Changed({ patch });

/**
 * @hime5 plover.specimen.drawing
 * @internal
 */
export type Drawing = (
  html: Html.H<Message>,
  state: State,
) => View.Content<Message, Router.PatchSearch>;

/** @hime5 plover.specimen.month */
const MONTH = DateTime.makeUnsafe("2026-11-01T00:00:00Z");

/** @hime5 plover.specimen.even */
const EVEN = { list: 40, detail: 60 } as const;

/** @internal */
export const initial = (): State => ({
  agreed: false,
  alerts: true,
  format: "markdown",
  story: "",
  tab: "week",
  title: "",
  checked: ["docs/plan.md"],
  color: "#3366cc",
  colors: ["red"],
  command: "",
  commandPath: [],
  crop: uncropped(),
  expanded: ["docs"],
  month: MONTH,
  note: "",
  open: "",
  owner: ["ada"],
  page: 6,
  password: Redacted.make(""),
  playing: false,
  reply: [],
  sizes: [EVEN.list, EVEN.detail],
  slide: 0,
  span: "request",
  spans: ["request"],
  stars: 3,
  starts: Option.getOrNull(Option.none()),
  stay: Option.getOrNull(Option.none()),
  step: "cart",
  view: "week",
});

/** @internal */
export const opened = (
  part: string,
): { readonly RequestedOpen: () => Message; readonly RequestedClose: () => Message } => ({
  RequestedOpen: () => set({ open: part }),
  RequestedClose: () => set({ open: "" }),
});

/** @hime5 plover.specimen.silence */
const SILENCE: { readonly message?: undefined } = {};

/** @internal */
export const unheard = (): undefined => {
  const { message } = SILENCE;
  return message;
};
