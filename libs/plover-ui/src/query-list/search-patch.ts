import { Option, Predicate, Record as Rec, String as Str, pipe } from "effect";
import { Command, Router } from "effect/ui";
import type { Component } from "effect/ui";

import type { ListSpec } from "./list-spec.ts";

/** @hime5 plover.query-list.patch */
type Patch = Readonly<Record<string, unknown>>;

const isBlank = (text: string): boolean => pipe(Str.trim(text), Str.isEmpty);

/** @internal */
export const searched = (
  { route }: ListSpec,
  patch: Patch,
  history: NonNullable<Parameters<typeof Router.PatchSearch.make>[0]["history"]>,
): Command.Mapped<ReturnType<typeof Router.PatchSearch.make>, Component.Noop> =>
  Router.PatchSearch.make({ route, patch, history, scroll: false }).pipe(Command.asNoop);

/** @internal */
export const filterPatch = (
  { filters }: ListSpec,
  texts: Readonly<Record<string, string>>,
): Patch =>
  pipe(
    filters.fields,
    Rec.map(({ argument }, name) =>
      pipe(
        Rec.get(texts, name),
        Option.filter(Predicate.not(isBlank)),
        Option.flatMap(argument.valueOf),
        Option.getOrUndefined,
      ),
    ),
  );
