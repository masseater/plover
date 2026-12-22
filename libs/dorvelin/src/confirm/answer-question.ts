import { Schema } from "effect";
import { Command } from "effect/ui";

/**
 * @hime5 dorvelin.confirm.answer-question
 * @internal
 */
export class AnswerQuestion extends Command.Service<AnswerQuestion>()(
  "@r_masseater/dorvelin/confirm/answer-question",
  { args: { id: Schema.String, confirmed: Schema.Boolean } },
) {}
