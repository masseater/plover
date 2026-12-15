import { DateTime, Effect, Exit, Layer, Redacted } from "effect";
import { HttpServerRequest, HttpServerResponse } from "effect/http";
import { TestClock } from "effect/testing";
import { expect, test } from "vite-plus/test";

import { HMAC, WebhookRefused, retiring, verifiedWebhook } from "./webhook.ts";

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

const received = (
  headers: Readonly<Record<string, string>>,
  nowSeconds: number,
): Effect.Effect<Exit.Exit<string, WebhookRefused>> => {
  const request = HttpServerRequest.fromWeb(
    new Request("https://app.test/hooks", { method: "POST", headers, body: BODY }),
  );
  const verified = TestClock.setTime(nowSeconds * MILLIS).pipe(
    Effect.andThen(verifiedWebhook({ secret: SECRET })),
    Effect.provideService(HttpServerRequest.HttpServerRequest, request),
  );
  return Layer.build(TestClock.layer()).pipe(
    Effect.flatMap((context) => Effect.provideContext(verified, context)),
    Effect.scoped,
    Effect.exit,
  );
};

test("a webhook passes only with a fresh timestamp and a signature made with the secret", () =>
  Effect.gen(function* webhook() {
    const signature = yield* signatureOf(`msg_1.${SENT_AT}.${BODY}`);
    const headers = {
      "webhook-id": "msg_1",
      "webhook-timestamp": `${SENT_AT}`,
      "webhook-signature": `v1,bm90IGl0 v1,${signature}`,
    };
    const fresh = yield* received(headers, SENT_AT + A_MINUTE);
    const stale = yield* received(headers, SENT_AT + AN_HOUR);
    const forged = yield* received({ ...headers, "webhook-id": "msg_2" }, SENT_AT);
    const bare = yield* received({ "webhook-id": "msg_1" }, SENT_AT);

    expect({ fresh, stale, forged, bare }).toStrictEqual({
      fresh: Exit.succeed(BODY),
      stale: Exit.fail(WebhookRefused.make({ reason: "stale" })),
      forged: Exit.fail(WebhookRefused.make({ reason: "signature" })),
      bare: Exit.fail(WebhookRefused.make({ reason: "missing" })),
    });
  }).pipe(Effect.runPromise));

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
