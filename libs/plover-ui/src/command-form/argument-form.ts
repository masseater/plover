import { CommandNotices } from "@r_masseater/plover-model/command-notices";
import {
  Array as Arr,
  Effect,
  Option,
  Predicate,
  Record as Rec,
  Schema,
  Stream,
  pipe,
} from "effect";
import { Subscription, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

import { Button, Form } from "#/draw-parts/index.ts";
import { Cluster, Stack } from "#/layout/index.ts";
import { flagged } from "#/mark-element/index.ts";

import { ArgumentField } from "./argument-field.ts";
import { FormSpecSchema, changedIn, errorIn, textsOf, validated, valuesOf } from "./form-spec.ts";
import { LeaveGuard } from "./leave-guard.ts";

/** @hime5 plover.command-form.texts */
const Texts = Schema.Record(Schema.String, Schema.String);

/** @hime5 plover.command-form.form-message */
const FormMessage = UiSchema.TaggedEnum({
  Edited: { name: Schema.String, text: Schema.String },
  Submitted: { texts: Texts },
  Ended: { succeeded: Schema.Boolean },
});

/** @hime5 plover.command-form.form-events */
const FormEvents = UiSchema.TaggedEnum({
  Filled: { values: Schema.Record(Schema.String, Schema.Unknown) },
});

const endings = (key: string): Stream.Stream<typeof FormMessage.Type> =>
  Effect.serviceOption(CommandNotices).pipe(
    Effect.map(Option.match({ onNone: () => Stream.empty, onSome: ({ told }) => told })),
    Stream.unwrap,
    Stream.filter((outcome) => outcome.key === key),
    Stream.map((outcome) =>
      FormMessage.Ended({ succeeded: Predicate.isTagged(outcome, "Succeeded") }),
    ),
  );

/**
 * @hime5 plover.command-form.argument-form
 * @internal
 */
export const ArgumentForm = Html.component({
  name: "PloverCommandForm",
  props: Schema.Struct({ spec: FormSpecSchema, busy: Schema.Boolean }),
  model: Schema.Struct({ edits: Texts, submitted: Schema.Boolean, sent: Schema.Boolean }),
  message: FormMessage,
  events: FormEvents,
}).make({
  init: () => ({ edits: {}, submitted: false, sent: false }),
  update: {
    Edited: (step, { name, text }) =>
      step.evolve({ edits: (edits) => ({ ...edits, [name]: text }) }),
    Submitted: (step, { texts }) => {
      const { spec, busy } = step.props;
      if (busy) {
        return step.model;
      }
      const edits = changedIn(spec, { ...step.model.edits, ...texts });
      return Option.match(validated(spec, edits, true).value, {
        onNone: () => step.set({ edits, submitted: true, sent: false }),
        onSome: (filled) =>
          step
            .set({ edits, submitted: false, sent: true })
            .emit(FormEvents.Filled({ values: valuesOf(spec, filled) })),
      });
    },
    Ended: (step, { succeeded }) => {
      if (!step.model.sent) {
        return step.model;
      }
      if (succeeded) {
        return step.set({ edits: {}, submitted: false, sent: false });
      }
      return step.evolve({ sent: false });
    },
  },
  subscriptions: ({ props }) => [
    Subscription.make(`plover/command-form/${props.spec.key}`, endings(props.spec.key)),
  ],
  view: (html, { edits, submitted, sent }) => {
    const { spec, busy } = html.props;
    const checked = validated(spec, edits, submitted);
    const isDirty = !sent && !Rec.isEmptyReadonlyRecord(changedIn(spec, edits));
    const fields = pipe(
      Rec.toEntries(textsOf(spec, edits)),
      Arr.flatMap(([name, text]) =>
        pipe(
          Rec.get(spec.fields, name),
          Option.map((drawn) =>
            ArgumentField(html, {
              name,
              drawn,
              text,
              error: errorIn(checked, name),
              onUpdate: (typed) => FormMessage.Edited({ name, text: typed }),
            }),
          ),
          Option.toArray,
        ),
      ),
    );
    return Form(html, {
      onEmit: ({ fields: texts }) => FormMessage.Submitted({ texts }),
      view: (form) =>
        Stack(form.root(html.form), { gap: "md" })
          .attr("data-busy", flagged(busy))
          .attr("data-command", spec.key)
          .attrs(spec.marks)
          .children(
            ...fields,
            Cluster(html.div, { justify: "end" }).children(
              Button(html, { props: { type: "submit", disabled: busy } }).children(spec.submit),
            ),
            LeaveGuard(html, { props: { dirty: isDirty } }),
          ),
    });
  },
});
