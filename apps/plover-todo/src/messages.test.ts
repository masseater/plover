import { Array as Arr, Effect, String as Str, pipe } from "effect";
import { Cookies } from "effect/http";
import { expect, test } from "vite-plus/test";

import { messages } from "./messages.ts";

const { built, withApp, localRuntime } = ploverTodo;

type Served = Effect.Success<typeof withApp>;

const page = (
  { client }: Served,
  path: string,
  headers: Readonly<Record<string, string>> = {},
): Effect.Effect<Shown> =>
  Effect.gen(function* ask() {
    const answer = yield* client.get(path, { headers: { accept: "text/html", ...headers } });
    const body = yield* answer.text;
    return { body, cookies: Cookies.toRecord(answer.cookies) };
  }).pipe(Effect.orDie);

const heading = (body: string): string => {
  const [, opened] = Str.split("<h1")(body);
  const [inside] = Str.split("</h1>")(opened ?? "");
  return pipe(Str.split(">")(inside), Arr.lastNonEmpty);
};

/** @hime5 plover-todo.messages.test.shown */
type Shown = Readonly<{ body: string; cookies: Readonly<Record<string, string>> }>;

const shownIn = (
  served: Served,
): Effect.Effect<
  Readonly<Record<"english" | "asked" | "remembered" | "accepted" | "pseudo", Shown>>
> =>
  Effect.all(
    {
      english: page(served, "/"),
      asked: page(served, "/?lang=ja"),
      remembered: page(served, "/", { cookie: "plover-lang=ja" }),
      accepted: page(served, "/", { "accept-language": "ja,en;q=0.5" }),
      pseudo: page(served, "/about?lang=x-pseudo"),
    },
    { concurrency: 1 },
  );

test("each request is shown in the locale it asks for, and the choice is remembered", () =>
  Effect.gen(function* localized() {
    yield* built;
    const served = yield* withApp;
    const { english, asked, remembered, accepted, pseudo } = yield* shownIn(served);

    expect({
      english: [heading(english.body), Str.includes('<html lang="en" dir="ltr"')(english.body)],
      asked: [heading(asked.body), Str.includes('<html lang="ja" dir="ltr"')(asked.body)],
      cookies: asked.cookies,
      remembered: heading(remembered.body),
      accepted: heading(accepted.body),
      pseudo: Str.includes(messages.pseudo("aboutHeading"))(pseudo.body),
    }).toStrictEqual({
      english: ["Todos", true],
      asked: ["やること", true],
      cookies: { "plover-lang": "ja" },
      remembered: "やること",
      accepted: "やること",
      pseudo: true,
    });
  }).pipe(Effect.scoped, Effect.provide(localRuntime), Effect.runPromise));
