import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import { Array as Arr, Effect, String as Str, pipe } from "effect";
import type { Miniflare } from "miniflare";
import { expect, test } from "vite-plus/test";

import { messages } from "./messages.ts";

const { built, withMiniflare } = ploverTodo;

const page = (
  miniflare: Miniflare,
  path: string,
  headers: Readonly<Record<string, string>> = {},
): Effect.Effect<Shown> =>
  Effect.gen(function* ask() {
    const url = yield* Effect.promise(() => miniflare.ready);
    const answer = yield* Effect.promise(() =>
      miniflare.dispatchFetch(new URL(path, url), { headers: { accept: "text/html", ...headers } }),
    );
    const body = yield* Effect.promise(() => answer.text());
    return { body, cookie: answer.headers.get("set-cookie") };
  });

const heading = (body: string): string => {
  const [, opened] = Str.split("<h1")(body);
  const [inside] = Str.split("</h1>")(opened ?? "");
  return pipe(Str.split(">")(inside), Arr.lastNonEmpty);
};

/** @hime5 plover-todo.messages.test.shown */
type Shown = Readonly<{ body: string; cookie: string | null }>;

const shownIn = (
  miniflare: Miniflare,
): Effect.Effect<
  Readonly<Record<"english" | "asked" | "remembered" | "accepted" | "pseudo", Shown>>
> =>
  Effect.all(
    {
      english: page(miniflare, "/"),
      asked: page(miniflare, "/?lang=ja"),
      remembered: page(miniflare, "/", { cookie: "plover-lang=ja" }),
      accepted: page(miniflare, "/", { "accept-language": "ja,en;q=0.5" }),
      pseudo: page(miniflare, "/about?lang=x-pseudo"),
    },
    { concurrency: 1 },
  );

test("each request is shown in the locale it asks for, and the choice is remembered", () =>
  Effect.gen(function* localized() {
    yield* built;
    const miniflare = yield* withMiniflare;
    const { english, asked, remembered, accepted, pseudo } = yield* shownIn(miniflare);

    expect({
      english: [heading(english.body), Str.includes('<html lang="en" dir="ltr"')(english.body)],
      asked: [heading(asked.body), Str.includes('<html lang="ja" dir="ltr"')(asked.body)],
      cookie: Str.includes("plover-lang=ja")(asked.cookie ?? ""),
      remembered: heading(remembered.body),
      accepted: heading(accepted.body),
      pseudo: Str.includes(messages.pseudo("aboutHeading"))(pseudo.body),
    }).toStrictEqual({
      english: ["Todos", true],
      asked: ["やること", true],
      cookie: true,
      remembered: "やること",
      accepted: "やること",
      pseudo: true,
    });
  }).pipe(Effect.scoped, Effect.provide(nodeServices), Effect.runPromise));
