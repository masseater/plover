import { Array as Arr, Schema } from "effect";
import { expect, expectTypeOf, test } from "vite-plus/test";

import { ownerAccess } from "#/access/index.ts";
import { lineSchema, linesSchema } from "#/bounded-text/index.ts";
import type { Notice } from "#/command-notices/index.ts";
import { verbatim } from "#/i18n/index.ts";

import { commandService } from "./command.ts";
import type { DestructiveArgs } from "./command.ts";
import { Confirmation } from "./confirmation.ts";

/** @hime5 plover.command.test.unkeyed */
interface Unkeyed {
  readonly unkeyed: true;
}

/** @hime5 plover.command.test.fields */
const fields = { id: Schema.String };

/** @hime5 plover.command.test.make */
const make = commandService<Unkeyed>();

type Declared = Parameters<typeof make>[0];

test("a command states whether it can be undone, and a destructive one takes a confirmation", () => {
  expectTypeOf<typeof fields>().not.toExtend<DestructiveArgs>();

  expect(() =>
    make({
      impact: "destructive",
      invalidates: () => [],
      optimistic: false,
      notice: { success: "none" },
      access: ownerAccess(),
      args: { ...fields, confirmation: Confirmation },
    }),
  ).toThrow("commandService has no key");
});

/** @hime5 plover.command.test.named */
type Named = (key: string, options: Readonly<Record<string, unknown>>) => unknown;

/** @hime5 plover.command.test.settled */
const settled = { impact: "reversible", optimistic: false, notice: { success: "none" } };

const isNamed = (made: unknown): made is Named => typeof made === "function";

const declared = (options: Readonly<Record<string, unknown>>) => (): unknown => {
  const named: unknown = commandService<Unkeyed>();
  return isNamed(named) && named("Lasting", options);
};

test("a command that could outlast the 30 seconds a Worker gets after the browser leaves is not declared, a stream is", () => {
  const shared = { ...settled, invalidates: Arr.empty, access: ownerAccess() };
  const minutes = { limits: { timeout: "2 minutes" } };

  expect(declared({ ...shared, ...minutes })).toThrow("a timeout over 30 seconds");
  expect(declared({ ...shared, limits: { timeout: "30 seconds" } })).not.toThrow();
  expect(declared({ ...shared, ...minutes, stream: true })).not.toThrow();
});

test("a command refuses a text argument without a maximum length, however deep it is", () => {
  const shared = { ...settled, invalidates: Arr.empty, access: ownerAccess() };
  const taking = (args: Schema.Struct.Fields): (() => unknown) => declared({ ...shared, args });
  const line = lineSchema({ max: 120 });
  const note = linesSchema({ max: 2000 });

  expect(taking({ title: Schema.String })).toThrow(
    "Lasting takes a text of any length in its argument title",
  );
  expect(taking({ title: line, tags: Schema.Array(Schema.String) })).toThrow("argument tags");
  expect(taking({ note: Schema.String.pipe(Schema.NullOr, Schema.optionalKey) })).toThrow(
    "argument note",
  );
  expect(taking({ key: Schema.String.pipe(Schema.Redacted) })).toThrow("argument key");
  expect(
    taking({
      title: line,
      note: note.pipe(Schema.optionalKey),
      key: line.pipe(Schema.Redacted),
      tags: Schema.Array(line),
      mode: Schema.Literals(["draft", "final"]),
      count: Schema.Finite,
      at: Schema.DateTimeUtcFromString,
      confirmation: Confirmation,
    }),
  ).not.toThrow();
});

test("a command says what it tells the person and how the screen changes before the answer", () => {
  const title = { args: { title: lineSchema({ max: 120 }) } };
  const base = {
    ...title,
    impact: "reversible",
    invalidates: () => [],
    access: ownerAccess(),
  } as const;
  const declare = (): readonly unknown[] => [
    make({
      ...base,
      success: Schema.Finite,
      optimistic: false,
      notice: {
        success: (args, done) => {
          expectTypeOf(args).toEqualTypeOf<Readonly<{ title: string }>>();
          expectTypeOf(done).toEqualTypeOf<number>();

          return verbatim(args.title);
        },
      },
    }),
  ];

  expect(declare).toThrow("commandService has no key");

  expectTypeOf<{ success: "none" }>().toExtend<Notice<{ title: string }, number, never>>();
  expectTypeOf<{ success: "none" }>().not.toExtend<Notice<{ title: string }, number, "full">>();
  expectTypeOf<Omit<Declared, "notice">>().not.toExtend<Declared>();
  expectTypeOf<Omit<Declared, "optimistic">>().not.toExtend<Declared>();
});
