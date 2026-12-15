import { Array as Arr, Effect, Layer } from "effect";
import { expect, expectTypeOf, test } from "vite-plus/test";

import {
  Notifier,
  heldNotices,
  marketingNotice,
  notifierLayer,
  transactionalNotice,
} from "./outbound-notice.ts";
import type { MarketingNotice } from "./outbound-notice.ts";

test("a marketing notice always carries the RFC 8058 one-click unsubscribe headers", () => {
  const notice = marketingNotice({
    to: "ann@example.com",
    subject: "News",
    text: "Hello",
    unsubscribe: "https://app.example/unsubscribe/abc",
  });

  expect(notice.headers).toStrictEqual({
    "List-Unsubscribe": "<https://app.example/unsubscribe/abc>",
    "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
  });

  expectTypeOf<Readonly<{ "List-Unsubscribe": string }>>().not.toExtend<
    MarketingNotice["headers"]
  >();
});

test("outside a live deployment nothing leaves the Worker and notices are held instead", () =>
  Effect.gen(function* held() {
    const delivered: string[] = [];
    const notifier = notifierLayer((notice) => Effect.sync(() => delivered.push(notice.subject)));
    const send = Notifier.pipe(
      Effect.flatMap((sendNotice) =>
        sendNotice(transactionalNotice({ to: "a@example.com", subject: "Receipt", text: "" })),
      ),
    );
    yield* Layer.build(notifier).pipe(
      Effect.flatMap((context) => Effect.provideContext(send, context)),
      Effect.scoped,
    );

    expect({ delivered, held: Arr.map(heldNotices(), ({ subject }) => subject) }).toStrictEqual({
      delivered: [],
      held: ["Receipt"],
    });
  }).pipe(Effect.runPromise));
