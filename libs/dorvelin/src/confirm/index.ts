import {
  Array as Arr,
  Boolean as Bool,
  Effect,
  Option,
  Result,
  Schema,
  Stream,
  pipe,
} from "effect";
import { Subscription, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { Dialog as KitDialog } from "effect/ui/kit";

import { clicked } from "#/describe-choices/index.ts";
import { describePart, performs } from "#/describe-part/index.ts";
import { flag, only } from "#/flag.ts";

import { AnswerQuestion } from "./answer-question.ts";
import { AskedQuestion, Confirmer } from "./confirmer.ts";

export { Confirmer, confirmerLayer } from "./confirmer.ts";

/** @hime5 dorvelin.confirm.no-question */
const NO_QUESTION: typeof AskedQuestion.Type = { id: "", title: "" };

/** @hime5 dorvelin.confirm.answer */
const ANSWER = { confirm: "confirm", cancel: "cancel" };

/** @hime5 dorvelin.confirm.message */
const ConfirmMessage = UiSchema.TaggedEnum({
  Asked: { waiting: Schema.Array(AskedQuestion) },
  Answered: { confirmed: Schema.Boolean },
  Passed: {},
});

/** @hime5 dorvelin.confirm.questions */
const questions = pipe(
  Confirmer,
  Effect.map(({ waiting }) => waiting),
  Stream.unwrap,
  Stream.map((waiting) => ConfirmMessage.Asked({ waiting })),
);

/** @hime5 dorvelin.confirm.listening */
const LISTENING = [Subscription.make("DorvelinQuestions", questions)];

const askedOfPerson = ({
  destructive = false,
  title,
}: typeof AskedQuestion.Type): string | undefined => only(destructive, title);

/** @hime5 dorvelin.confirm.headless */
const Headless = Html.component({
  name: "DorvelinConfirmDialog",
  model: Schema.Struct({ open: Schema.Boolean, question: AskedQuestion }),
  message: ConfirmMessage,
  restore: false,
}).make({
  init: () => ({ open: false, question: NO_QUESTION }),
  update: {
    Asked: (step, { waiting }) =>
      pipe(
        Arr.head(waiting),
        Option.match({
          onNone: () => step.evolve({ open: false }),
          onSome: (question) => step.evolve({ open: true, question }),
        }),
      ),
    Answered: (step, { confirmed }) =>
      step.run(AnswerQuestion.make({ id: step.model.question.id, confirmed })),
    Passed: (step) => step.model,
  },
  subscriptions: () => LISTENING,
  parts: (part, { open, question }) =>
    part.child(KitDialog, {
      props: { open, modal: true, disablePointerDismissal: true, topLayer: true },
      onEmit: {
        RequestedClose: () => ConfirmMessage.Answered({ confirmed: false }),
        RequestedOpen: () => ConfirmMessage.Passed(),
        Settled: () => ConfirmMessage.Passed(),
      },
      parts: (dialog) => ({
        ...dialog,
        question,
        popup: part.part(dialog.popup, (element) =>
          element.attrs({ role: "alertdialog", "data-agent-confirm": askedOfPerson(question) }),
        ),
        confirm: part.part("button", (element) =>
          element
            .attrs({
              type: "button",
              "data-agent-item": "answer",
              "data-agent-option": ANSWER.confirm,
              "data-destructive": flag(question.destructive),
            })
            .on("click", ConfirmMessage.Answered({ confirmed: true })),
        ),
        cancel: part.part("button", (element) =>
          element
            .attrs({
              type: "button",
              "data-agent-item": "answer",
              "data-agent-option": ANSWER.cancel,
              autofocus: "",
            })
            .on("click", ConfirmMessage.Answered({ confirmed: false })),
        ),
      }),
    }),
});

/** @stability experimental */
export const ConfirmDialog = describePart(Headless, {
  kind: "confirm-dialog",
  anchors: ["popup"],
  face: (_props, element) => ({ open: element.matches("[data-open]") }),
  actions: {
    answer: performs("Answer the question, true to confirm.", Schema.Boolean, (element, value) =>
      pipe(
        Result.succeed(value),
        Result.flatMap((confirmed) =>
          clicked(
            element,
            "answer",
            Bool.match(confirmed, { onFalse: () => ANSWER.cancel, onTrue: () => ANSWER.confirm }),
          ),
        ),
      ),
    ),
  },
});
