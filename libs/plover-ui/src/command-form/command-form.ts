import { guardOf } from "@r_masseater/plover-model/access";
import type { LocalizedText } from "@r_masseater/plover-model/i18n";
import { Predicate, Record as Rec, pipe } from "effect";
import type { Brand } from "effect";
import { Command } from "effect/ui";
import type { Router, View } from "effect/ui";
import type { Html } from "effect/ui/html";

import { drawnOf } from "#/argument-fields/index.ts";
import type { Written } from "#/argument-fields/index.ts";
import type { AutofillToken } from "#/forms/index.ts";
import { formToolAttributes } from "#/webmcp/index.ts";

import { ArgumentForm } from "./argument-form.ts";

/** @hime5 plover.command-form.missing */
type Missing = null | undefined;

/** @hime5 plover.command-form.fillable */
type Fillable = string | number | boolean;

/** @hime5 plover.command-form.free */
type Free = boolean | Brand.Brand<string>;

type Chosen<Value> = [Value] extends [Free]
  ? unknown
  : [string] extends [Value]
    ? unknown
    : [number] extends [Value]
      ? unknown
      : { readonly choices: Readonly<Record<Value & (string | number), LocalizedText>> };

/** @stability experimental */
export type ArgumentOptions<Value> = Chosen<Value> & {
  readonly label: LocalizedText;
  readonly description?: LocalizedText;
  readonly placeholder?: LocalizedText;
  readonly autocomplete?: AutofillToken;
  readonly initial?: Value;
};

/** @stability experimental */
export type ArgumentFields<Args> = {
  readonly [
    Name in keyof Args as Exclude<Args[Name], Missing> extends Fillable
      ? Exclude<Name, "confirmation">
      : never
  ]?: ArgumentOptions<Exclude<Args[Name], Missing>>;
};

type Rest<Args, Fields> = Omit<Args, keyof Fields | "confirmation">;

type Given<Args, Fields> =
  Partial<Rest<Args, Fields>> extends Rest<Args, Fields>
    ? { readonly given?: Rest<Args, Fields> }
    : { readonly given: Rest<Args, Fields> };

/** @stability experimental */
export type FilledArgs<Args> = "confirmation" extends keyof Args
  ? Omit<Args, "confirmation">
  : Args;

const schemasOf = (command: unknown): Readonly<Record<string, unknown>> => {
  if (
    Predicate.hasProperty(command, "args") &&
    Predicate.hasProperty(command.args, "fields") &&
    Predicate.isObject(command.args.fields)
  ) {
    return { ...command.args.fields };
  }
  return {};
};

/** @stability experimental */
export function CommandForm<
  Msg,
  Args,
  Group extends string,
  const Fields extends ArgumentFields<Args>,
>(
  html: Html.H<Msg>,
  options: Given<Args, Fields> &
    Readonly<{
      command: Command.Definition<Args, unknown, boolean, unknown, Group>;
      fields: Fields & Readonly<Record<Exclude<keyof Fields, keyof ArgumentFields<Args>>, never>>;
      submit: LocalizedText;
      key?: string;
      onSubmit: (args: FilledArgs<Args>) => Msg;
    }>,
): View.Content<Msg, Router.Router | Router.Retry>;
export function CommandForm<Msg>(
  html: Html.H<Msg>,
  options: Readonly<{
    command: Command.Definition.Any;
    fields: Readonly<Record<string, Written>>;
    given?: Readonly<Record<string, unknown>>;
    submit: LocalizedText;
    key?: string;
    onSubmit: (args: Readonly<Record<string, unknown>>) => Msg;
  }>,
): View.Content<Msg, Router.Router | Router.Retry> {
  const { command, fields, given, submit, onSubmit } = options;
  const key = Command.nameOf(command);
  const draw = drawnOf(`CommandForm of ${key}`, schemasOf(command));
  return ArgumentForm(html, {
    key: options.key,
    props: {
      busy: html.isRunning(command),
      spec: {
        key,
        fields: pipe(fields, Rec.map(draw)),
        submit,
        marks: formToolAttributes(command, guardOf(command)),
      },
    },
    onEmit: ({ values }) => onSubmit({ ...given, ...values }),
  });
}
