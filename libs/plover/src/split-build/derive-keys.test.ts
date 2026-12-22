import { Array as Arr, Effect, Option, pipe } from "effect";
import { expect, test } from "vite-plus/test";

import { deriveKeys } from "./derive-keys.ts";

/** @hime5 plover.derive-keys.test.file */
const FILE = "/app/src/entities/todo/model/list-todos.ts";

const derived = (lines: readonly string[]): Effect.Effect<Option.Option<string>> =>
  deriveKeys({ file: FILE, code: pipe(lines, Arr.join("\n")) }).pipe(
    Effect.map(Option.map(({ code }) => code)),
  );

/** @hime5 plover.derive-keys.test.plover */
const PLOVER =
  'import { commandService, infiniteQueryService, queryService, streamQueryService } from "@r_masseater/plover";';

test("a query declared without a key gets its class name as the key", () =>
  Effect.gen(function* named() {
    const code = yield* derived([
      PLOVER,
      "export class ListTodos extends queryService<ListTodos>()({ success, staleTime: 0 }) {}",
    ]);
    const expected = pipe(
      [
        PLOVER,
        'export class ListTodos extends queryService<ListTodos>()("ListTodos", { success, staleTime: 0 }) {}',
      ],
      Arr.join("\n"),
    );

    expect(code).toStrictEqual(Option.some(expected));
  }).pipe(Effect.runPromise));

test("commands, infinite queries and stream queries get their class names too", () =>
  Effect.gen(function* kinds() {
    const code = yield* derived([
      PLOVER,
      "class AddTodo extends commandService<AddTodo>()({ args }) {}",
      "class Feed extends infiniteQueryService<Feed>()({ page }) {}",
      "class Live extends streamQueryService<Live>()({ success }) {}",
    ]);

    expect(
      pipe(
        code,
        Option.getOrElse(() => ""),
      ),
    ).toContain(
      pipe(
        [
          'class AddTodo extends commandService<AddTodo>()("AddTodo", { args }) {}',
          'class Feed extends infiniteQueryService<Feed>()("Feed", { page }) {}',
          'class Live extends streamQueryService<Live>()("Live", { success }) {}',
        ],
        Arr.join("\n"),
      ),
    );
  }).pipe(Effect.runPromise));

test("a command declared without options gets its class name as the only argument", () =>
  Effect.gen(function* bare() {
    const code = yield* derived([PLOVER, "export class Ping extends commandService<Ping>()() {}"]);

    expect(
      pipe(
        code,
        Option.getOrElse(() => ""),
      ),
    ).toContain('export class Ping extends commandService<Ping>()("Ping") {}');
  }).pipe(Effect.runPromise));

test("a renamed import of plover's queryService is followed", () =>
  Effect.gen(function* renamed() {
    const code = yield* derived([
      'import { queryService as remoteService } from "@r_masseater/plover";',
      "// 日本語のコメントの後でも位置がずれない",
      "export class ReadMemo extends remoteService<ReadMemo>()({ success }) {}",
    ]);

    expect(
      pipe(
        code,
        Option.getOrElse(() => ""),
      ),
    ).toContain(
      'export class ReadMemo extends remoteService<ReadMemo>()("ReadMemo", { success }) {}',
    );
  }).pipe(Effect.runPromise));

test("a Query that is not plover's is left alone", () =>
  Effect.gen(function* foreign() {
    const code = yield* derived([
      'import { Query } from "effect/ui";',
      'export class ListTodos extends Query.Service<ListTodos>()("todo/ListTodos", { success }) {}',
    ]);

    expect(code).toStrictEqual(Option.none());
  }).pipe(Effect.runPromise));
