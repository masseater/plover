import { Credentials, apiTokenCredentials } from "@distilled.cloud/cloudflare/Credentials";
import { Array as Arr, Effect, Option, Redacted, String as Str, pipe } from "effect";
import { HttpClient, HttpClientResponse } from "effect/http";
import type { HttpClientRequest } from "effect/http";
import { expect, test } from "vite-plus/test";

import { demotedRateOf, readDemotions } from "./demotions.ts";

/** @hime5 cloudflare-site.demotions.test.account */
const ACCOUNT = "fake-account";

/** @hime5 cloudflare-site.demotions.test.namespace-id */
const NAMESPACE_ID = "fake-namespace";

/** @hime5 cloudflare-site.demotions.test.demoted-script */
const DEMOTED_SCRIPT = "demoted-web";

/** @hime5 cloudflare-site.demotions.test.promoted-script */
const PROMOTED_SCRIPT = "promoted-web";

/** @hime5 cloudflare-site.demotions.test.key-not-found */
const KEY_NOT_FOUND = 10_009;

/** @hime5 cloudflare-site.demotions.test.demoted-rate */
const DEMOTED_RATE = 0.05;

/** @hime5 cloudflare-site.demotions.test.root */
const ROOT = apiTokenCredentials({ apiToken: Redacted.make("fake-root-token") });

/** @hime5 cloudflare-site.demotions.test.namespace-titles */
type NamespaceTitles = readonly string[];

const envelope = (result: unknown, resultInfo: Readonly<Record<string, unknown>>): Response =>
  Response.json({ success: true, errors: [], messages: [], result, result_info: resultInfo });

const namespacesAnswer = (titles: NamespaceTitles): Response =>
  envelope(
    pipe(
      titles,
      Arr.map((title) => ({ id: NAMESPACE_ID, title })),
    ),
    { page: 1, per_page: 20, count: titles.length, total_count: titles.length, total_pages: 1 },
  );

const keysAnswer = (): Response =>
  envelope([{ name: PROMOTED_SCRIPT }, { name: DEMOTED_SCRIPT }], { count: 2, cursor: "" });

const valueAnswer = (): Response => Response.json({ rate: DEMOTED_RATE });

const goneAnswer = (): Response => {
  const errors = [{ code: KEY_NOT_FOUND, message: "get: 'key not found'" }];
  return Response.json({ success: false, errors, messages: [], result: {} }, { status: 404 });
};

/** @hime5 cloudflare-site.demotions.test.route */
type Route = readonly [matches: (path: string) => boolean, answer: () => Response];

const routesFor = (titles: NamespaceTitles): readonly Route[] => [
  [Str.endsWith("/storage/kv/namespaces"), (): Response => namespacesAnswer(titles)],
  [Str.endsWith("/keys"), keysAnswer],
  [Str.endsWith(`/values/${DEMOTED_SCRIPT}`), valueAnswer],
  [Str.includes("/values/"), goneAnswer],
];

const notFound = (): Response => new Response("not found", { status: 404 });

const answerFor = (titles: NamespaceTitles, path: string): Response =>
  pipe(
    routesFor(titles),
    Arr.findFirst(([matches]) => matches(path)),
    Option.match({
      onNone: notFound,
      onSome: ([, answer]) => answer(),
    }),
  );

const answering =
  (titles: NamespaceTitles) =>
  (
    request: HttpClientRequest.HttpClientRequest,
  ): Effect.Effect<HttpClientResponse.HttpClientResponse> => {
    const answer = answerFor(titles, new URL(request.url).pathname);
    return Effect.succeed(HttpClientResponse.fromWeb(request, answer));
  };

const runIn = (
  titles: NamespaceTitles,
): (<Success, Failure>(
  read: Effect.Effect<Success, Failure, Credentials | HttpClient.HttpClient>,
) => Promise<Success>) => {
  const client = HttpClient.make(answering(titles));
  return (read) =>
    read.pipe(
      Effect.provideService(HttpClient.HttpClient, client),
      Effect.provideService(Credentials, Effect.succeed(ROOT)),
      Effect.runPromise,
    );
};

const rateIn = (titles: NamespaceTitles, scriptName: string): Promise<Option.Option<number>> =>
  demotedRateOf(ACCOUNT, scriptName).pipe(runIn(titles));

test("a demoted Worker keeps the rate the governor recorded", () =>
  expect(rateIn(["governor-demotions"], DEMOTED_SCRIPT)).resolves.toStrictEqual(
    Option.some(DEMOTED_RATE),
  ));

test("a Worker the governor did not demote has no lowered rate", () =>
  expect(rateIn(["governor-demotions"], "other-web")).resolves.toStrictEqual(Option.none()));

test("a demotion that is removed while they are read is left out", () =>
  expect(readDemotions(ACCOUNT).pipe(runIn(["governor-demotions"]))).resolves.toStrictEqual([
    [DEMOTED_SCRIPT, { rate: DEMOTED_RATE }],
  ]));

test("an account without the demotions namespace lowers no rate", () =>
  expect(rateIn(["other-namespace"], DEMOTED_SCRIPT)).resolves.toStrictEqual(Option.none()));
