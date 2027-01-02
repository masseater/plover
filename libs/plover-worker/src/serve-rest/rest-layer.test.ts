import {
  Add,
  Catalog,
  Feed,
  Fire,
  Greeter,
  LAST_PAGE,
  Live,
  Probe,
  REJECTION,
  SECRET,
  fired,
  implementations,
} from "@r_masseater/plover-model/doubles";
import { Effect, Layer, Option, Schema } from "effect";
import { HttpRouter } from "effect/http";
import { expect, test } from "vite-plus/test";

import { restLayer } from "./rest-layer.ts";

/** @hime5 plover.rest-layer.test.opening-page */
const OPENING_PAGE = 1;

/** @hime5 plover.rest-layer.test.following-page */
const FOLLOWING_PAGE = 2;

/** @hime5 plover.rest-layer.test.site */
const SITE = "https://app.example";

/** @hime5 plover.rest-layer.test.ok */
const OK = 200;

/** @hime5 plover.rest-layer.test.no-content */
const NO_CONTENT = 204;

/** @hime5 plover.rest-layer.test.unchanged */
const UNCHANGED = 304;

/** @hime5 plover.rest-layer.test.bad */
const BAD = 400;

/** @hime5 plover.rest-layer.test.forbidden */
const FORBIDDEN = 403;

/** @hime5 plover.rest-layer.test.missing */
const MISSING = 404;

/** @hime5 plover.rest-layer.test.rejected */
const REJECTED = 422;

/** @hime5 plover.rest-layer.test.defect */
const DEFECT = 500;

/** @hime5 plover.rest-layer.test.greeter */
const greeter = Layer.succeed(Greeter)({ name: "test" });

/** @hime5 plover.rest-layer.test.implemented */
const implemented = implementations.pipe(Layer.provide(greeter));

/** @hime5 plover.rest-layer.test.app */
const app = restLayer.pipe(Layer.provide(implemented));

/** @hime5 plover.rest-layer.test.search */
type Search = Readonly<Record<string, string>>;

/** @hime5 plover.rest-layer.test.answer */
interface Answer {
  readonly status: number;
  readonly cache: Option.Option<string>;
  readonly tag: Option.Option<string>;
  readonly body: Option.Option<unknown>;
}

const parse = Schema.decodeEffect(Schema.fromJsonString(Schema.Unknown));

const bodyOf = (text: string): Effect.Effect<Option.Option<unknown>> => {
  if (text === "") {
    return Effect.succeedNone;
  }
  return parse(text).pipe(Effect.orDie, Effect.asSome);
};

const headerOf = (response: Response, name: string): Option.Option<string> =>
  Option.fromNullishOr(response.headers.get(name));

const read = (response: Response): Effect.Effect<Answer> =>
  Effect.promise(() => response.text()).pipe(
    Effect.flatMap(bodyOf),
    Effect.map((body) => ({
      status: response.status,
      cache: headerOf(response, "cache-control"),
      tag: headerOf(response, "etag"),
      body,
    })),
  );

const answer = (request: Request): Effect.Effect<Answer> =>
  Effect.acquireUseRelease(
    Effect.sync(() => HttpRouter.toWebHandler(app, { disableLogger: true })),
    ({ handler }) => Effect.promise(() => handler(request)).pipe(Effect.flatMap(read)),
    ({ dispose }) => Effect.promise(dispose),
  );

const query = (key: string, search: Search, headers: Search = {}): Effect.Effect<Answer> =>
  answer(new Request(`${SITE}/_api/${key}?${new URLSearchParams(search)}`, { headers }));

const command = (key: string, body: string, headers: Search = {}): Effect.Effect<Answer> =>
  answer(
    new Request(`${SITE}/_api/${key}`, {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body,
    }),
  );

test("a query answers GET with its encoded value, which the browser keeps but asks about again each time", () =>
  Effect.gen(function* queries() {
    const catalog = yield* query(Catalog.key, { args: '{"shelf":"a"}' });

    expect({ ...catalog, tag: Option.isSome(catalog.tag) }).toStrictEqual({
      status: OK,
      cache: Option.some("private, no-cache"),
      tag: true,
      body: Option.some(["a-1", "a-2"]),
    });
  }).pipe(Effect.runPromise));

test("a query whose value has not changed since the browser's copy answers 304 without a body", () =>
  Effect.gen(function* revalidated() {
    const first = yield* query(Catalog.key, { args: '{"shelf":"a"}' });
    const held = { "if-none-match": Option.getOrElse(first.tag, () => "") };
    const again = yield* query(Catalog.key, { args: '{"shelf":"a"}' }, held);
    const other = yield* query(Catalog.key, { args: '{"shelf":"b"}' }, held);

    expect([again.status, Option.isNone(again.body), other.status]).toStrictEqual([
      UNCHANGED,
      true,
      OK,
    ]);
  }).pipe(Effect.runPromise));

test("an infinite query answers the first page without a cursor and the page a cursor names", () =>
  Effect.gen(function* pages() {
    const first = yield* query(Feed.key, { args: '{"room":"r"}' });
    const last = yield* query(Feed.key, { args: '{"room":"r"}', cursor: String(LAST_PAGE) });

    expect({ first: first.body, last: last.body }).toStrictEqual({
      first: Option.some({ items: [OPENING_PAGE], next: FOLLOWING_PAGE }),
      last: Option.some({ items: [LAST_PAGE] }),
    });
  }).pipe(Effect.runPromise));

test("a command answers POST with its message, or 204 when it has none, and is never cached", () =>
  Effect.gen(function* commands() {
    const added = yield* command(Add.key, '{"title":"milk"}');
    const logged = yield* command(Fire.key, '{"title":"rest"}');

    expect({ added, logged, fired: fired.includes("rest") }).toStrictEqual({
      added: {
        status: OK,
        cache: Option.some("no-store"),
        tag: Option.none(),
        body: Option.some("MILK"),
      },
      logged: {
        status: NO_CONTENT,
        cache: Option.some("no-store"),
        tag: Option.none(),
        body: Option.none(),
      },
      fired: true,
    });
  }).pipe(Effect.runPromise));

test("a typed failure answers a 422 problem that carries the encoded error, and a defect answers 500 without its details", () =>
  Effect.gen(function* failing() {
    const rejected = yield* query(Probe.key, { args: '{"mode":"fail"}' });
    const defect = yield* query(Probe.key, { args: '{"mode":"die"}' });

    expect([rejected.status, rejected.cache, rejected.tag]).toStrictEqual([
      REJECTED,
      Option.some("no-store"),
      Option.none(),
    ]);
    expect(Option.getOrUndefined(rejected.body)).toMatchObject({
      type: "about:blank",
      title: "Unprocessable Content",
      status: REJECTED,
      instance: `/_api/${Probe.key}`,
      failure: REJECTION,
    });
    expect(defect.status).toBe(DEFECT);
    expect(String(defect.body)).not.toContain(SECRET);
  }).pipe(Effect.runPromise));

test("arguments that do not fit the service's schema answer 400 before the implementation runs", () =>
  Effect.gen(function* invalid() {
    const wrong = yield* query(Probe.key, { args: '{"mode":"explode"}' });
    const garbled = yield* query(Probe.key, { args: "{" });

    expect([wrong.status, garbled.status]).toStrictEqual([BAD, BAD]);
  }).pipe(Effect.runPromise));

test("a command sent from another site is refused, and a stream is not routed", () =>
  Effect.gen(function* refused() {
    const foreign = yield* command(Add.key, '{"title":"x"}', { origin: "https://evil.example" });
    const stream = yield* query(Live.key, {});

    expect([foreign.status, stream.status]).toStrictEqual([FORBIDDEN, MISSING]);
  }).pipe(Effect.runPromise));

test("a query posted with the arguments of a command, not its own body, answers 400", () =>
  Effect.gen(function* posted() {
    const wrong = yield* command(Catalog.key, '{"shelf":"a"}');
    const body = yield* command(Catalog.key, String.raw`{"args":"{\"shelf\":\"a\"}"}`);

    expect([wrong.status, body.status, Option.getOrUndefined(body.body)]).toStrictEqual([
      BAD,
      OK,
      ["a-1", "a-2"],
    ]);
  }).pipe(Effect.runPromise));
