import { unstacked } from "@r_masseater/plover-model/doubles";
import {
  Array as Arr,
  DateTime,
  Deferred,
  Effect,
  Exit,
  Fiber,
  MutableRef,
  Redacted,
} from "effect";
import { HttpServerRequest, HttpServerResponse } from "effect/http";
import { TestClock } from "effect/testing";
import { expect, test } from "vite-plus/test";

import { HMAC, retiring, verifiedWebhook } from "./webhook.ts";
import type { WebhookNotice } from "./webhook.ts";

/** @hime5 plover.webhook.test.key */
const KEY = "plover-test-key";

/** @hime5 plover.webhook.test.secret */
const SECRET = Redacted.make(`whsec_${btoa(KEY)}`);

/** @hime5 plover.webhook.test.sent-at */
const SENT_AT = 1_700_000_000;

/** @hime5 plover.webhook.test.millis */
const MILLIS = 1000;

/** @hime5 plover.webhook.test.a-minute */
const A_MINUTE = 60;

/** @hime5 plover.webhook.test.an-hour */
const AN_HOUR = 3600;

/** @hime5 plover.webhook.test.three-days */
const THREE_DAYS = 259_200;

/** @hime5 plover.webhook.test.body */
const BODY = '{"type":"paid"}';

const signatureOf = (content: string): Effect.Effect<string> =>
  Effect.promise(() =>
    crypto.subtle.importKey("raw", new TextEncoder().encode(KEY), HMAC, false, ["sign"]),
  ).pipe(
    Effect.flatMap((key) =>
      Effect.promise(() => crypto.subtle.sign(HMAC.name, key, new TextEncoder().encode(content))),
    ),
    Effect.map((signed) => btoa(String.fromCodePoint(...new Uint8Array(signed)))),
  );

/** @hime5 plover.webhook.test.headers */
type Headers = Readonly<Record<string, string>>;

const signedAs = (id: string, sentAt: number): Effect.Effect<Headers> =>
  signatureOf(`${id}.${sentAt}.${BODY}`).pipe(
    Effect.map((signature) => ({
      "webhook-id": id,
      "webhook-timestamp": `${sentAt}`,
      "webhook-signature": `v1,bm90IGl0 v1,${signature}`,
    })),
  );

const receivedBy =
  <Failure>(handle: (notice: WebhookNotice) => Effect.Effect<unknown, Failure>) =>
  (headers: Headers): Effect.Effect<number, Failure> => {
    const request = HttpServerRequest.fromWeb(
      new Request("https://app.test/hooks", { method: "POST", headers, body: BODY }),
    );
    return verifiedWebhook({ secret: SECRET })(handle).pipe(
      Effect.provideService(HttpServerRequest.HttpServerRequest, request),
      Effect.map((response) => response.status),
    );
  };

/** @hime5 plover.webhook.test.handled */
const handled = MutableRef.make<readonly WebhookNotice[]>([]);

const kept = (notice: WebhookNotice): Effect.Effect<void> =>
  Effect.sync(() => {
    MutableRef.update(handled, Arr.append(notice));
  });

test("a webhook reaches its handler only with a fresh timestamp and a signature made with the secret", () =>
  Effect.gen(function* webhook() {
    MutableRef.set(handled, []);
    const received = receivedBy(kept);
    const headers = yield* signedAs("msg_1", SENT_AT);
    yield* TestClock.setTime((SENT_AT + A_MINUTE) * MILLIS);
    const fresh = yield* received(headers);
    const forged = yield* received({ ...headers, "webhook-id": "msg_2" });
    const bare = yield* received({ "webhook-id": "msg_1" });
    yield* TestClock.setTime((SENT_AT + AN_HOUR) * MILLIS);
    const stale = yield* received(headers);

    expect({ fresh, forged, bare, stale, handled: MutableRef.get(handled) }).toStrictEqual({
      fresh: 204,
      forged: 400,
      bare: 400,
      stale: 400,
      handled: [{ id: "msg_1", body: BODY }],
    });
  }).pipe(Effect.provide(TestClock.layer()), Effect.runPromise));

test("a notice sent again is answered without handling it again, also days later", () =>
  Effect.gen(function* repeats() {
    MutableRef.set(handled, []);
    const received = receivedBy(kept);
    yield* TestClock.setTime(SENT_AT * MILLIS);
    const headers = yield* signedAs("msg_again", SENT_AT);
    const first = yield* received(headers);
    const second = yield* received(headers);
    yield* TestClock.adjust("3 days");
    const later = yield* signedAs("msg_again", SENT_AT + THREE_DAYS);
    const third = yield* received(later);

    expect({
      answers: { first, second, third },
      handled: MutableRef.get(handled),
    }).toStrictEqual({
      answers: { first: 204, second: 204, third: 204 },
      handled: [{ id: "msg_again", body: BODY }],
    });
  }).pipe(Effect.provide(TestClock.layer()), Effect.runPromise));

/** @hime5 plover.webhook.test.gate */
type Gate = Deferred.Deferred<string, "broken">;

const overlapping = Effect.fn(function* overlapping(
  headers: Headers,
  gate: Gate,
): Effect.fn.Return<Readonly<{ during: number; failed: Exit.Exit<number, "broken"> }>, "broken"> {
  const handling = yield* Deferred.make<boolean>();
  const waiting = receivedBy(() =>
    Deferred.succeed(handling, true).pipe(Effect.andThen(Deferred.await(gate))),
  );
  const first = yield* waiting(headers).pipe(
    Effect.exit,
    Effect.forkChild({ startImmediately: true }),
  );
  yield* Deferred.await(handling);
  const during = yield* waiting(headers);
  yield* Deferred.fail(gate, "broken");
  const failed = yield* Fiber.join(first);
  return { during, failed: unstacked(failed) };
});

test("a notice sent again while it is being handled is asked to come back, and one that failed is handled again", () =>
  Effect.gen(function* overlaps() {
    yield* TestClock.setTime(SENT_AT * MILLIS);
    const headers = yield* signedAs("msg_slow", SENT_AT);
    const gate: Gate = yield* Deferred.make<string, "broken">();
    const { during, failed } = yield* overlapping(headers, gate);
    const after = yield* receivedBy(() => Effect.void)(headers);

    expect({ during, failed, after }).toStrictEqual({
      during: 409,
      failed: Exit.fail("broken"),
      after: 204,
    });
  }).pipe(Effect.provide(TestClock.layer()), Effect.runPromise));

test("a retiring route names when it was deprecated and when it stops", () => {
  const response = retiring({
    deprecatedAt: DateTime.makeUnsafe("2026-12-01T00:00:00Z"),
    sunsetAt: DateTime.makeUnsafe("2027-06-01T00:00:00Z"),
    link: "https://app.test/docs/v2",
  })(HttpServerResponse.empty());

  expect(response.headers).toMatchObject({
    deprecation: "@1796083200",
    sunset: "Tue, 01 Jun 2027 00:00:00 GMT",
    link: '<https://app.test/docs/v2>; rel="sunset"',
  });
});
