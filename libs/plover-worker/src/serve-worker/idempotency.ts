import { CurrentClient } from "@r_masseater/plover-model/access.ts";
import {
  Array as Arr,
  Deferred,
  Effect,
  MutableHashMap,
  Option,
  Predicate,
  Record as Rec,
  Schema,
} from "effect";
import { Base64Url } from "effect/encoding";
import { HttpServerRequest, HttpServerResponse } from "effect/http";

import { problemAnswer } from "./problem-details.ts";

/** @hime5 plover.idempotency.header */
const HEADER = "idempotency-key";

/** @hime5 plover.idempotency.replayed */
const REPLAYED = "idempotent-replayed";

/** @hime5 plover.idempotency.keep-minutes */
const KEEP_MINUTES = 10;

/** @hime5 plover.idempotency.millis-per-minute */
const MILLIS_PER_MINUTE = 60_000;

/** @hime5 plover.idempotency.keep-millis */
const KEEP_MILLIS = KEEP_MINUTES * MILLIS_PER_MINUTE;

/** @hime5 plover.idempotency.cache-seconds */
const CACHE_SECONDS = 86_400;

/** @hime5 plover.idempotency.most-slots */
const MOST_SLOTS = 10_000;

/** @hime5 plover.idempotency.server-error */
const SERVER_ERROR = 500;

/** @hime5 plover.idempotency.mismatch */
const MISMATCH = 422;

/** @hime5 plover.idempotency.snapshot */
const Snapshot = Schema.Struct({
  digest: Schema.String,
  status: Schema.Finite,
  headers: Schema.Record(Schema.String, Schema.String),
  body: Schema.String,
});

/** @hime5 plover.idempotency.slot */
interface Slot {
  readonly expires: number;
  readonly snapshot: Deferred.Deferred<Option.Option<typeof Snapshot.Type>>;
}

/** @hime5 plover.idempotency.slots */
const slots = MutableHashMap.empty<string, Slot>();

/** @hime5 plover.idempotency.snapshot-json */
const SnapshotJson = Schema.fromJsonString(Snapshot);

const digestOf = (text: string): Effect.Effect<string> =>
  Effect.promise(() => crypto.subtle.digest("SHA-256", new TextEncoder().encode(text))).pipe(
    Effect.map((digest) => Base64Url.encode(new Uint8Array(digest))),
  );

const replayed = (snapshot: typeof Snapshot.Type): HttpServerResponse.HttpServerResponse =>
  HttpServerResponse.text(snapshot.body, {
    status: snapshot.status,
    headers: { ...snapshot.headers, [REPLAYED]: "true" },
  });

const snapshotOf =
  (digest: string) =>
  (response: HttpServerResponse.HttpServerResponse): Effect.Effect<typeof Snapshot.Type> => {
    const web = HttpServerResponse.toWeb(response);
    return Effect.promise(() => web.text()).pipe(
      Effect.map((body) => ({
        digest,
        status: web.status,
        headers: Rec.fromEntries(web.headers.entries()),
        body,
      })),
    );
  };

const cacheUrl = (origin: string, slot: string): string =>
  `${origin}/_plover/idempotency/${encodeURIComponent(slot)}`;

/** @hime5 plover.idempotency.cache-name */
const CACHE_NAME = "plover-idempotency";

const sharedCache: Effect.Effect<Option.Option<Cache>> = Effect.suspend(() => {
  if (!Reflect.has(globalThis, "caches")) {
    return Effect.succeedNone;
  }
  return Effect.promise(() => caches.open(CACHE_NAME)).pipe(Effect.asSome);
});

const parsedSnapshot = (
  found: Response | undefined,
): Effect.Effect<Option.Option<typeof Snapshot.Type>> => {
  if (Predicate.isUndefined(found)) {
    return Effect.succeedNone;
  }
  return Effect.promise(() => found.text()).pipe(Effect.map(Schema.decodeOption(SnapshotJson)));
};

const cachedSnapshot = (url: string): Effect.Effect<Option.Option<typeof Snapshot.Type>> =>
  sharedCache.pipe(
    Effect.flatMap(
      Option.match({
        onNone: () => Effect.succeedNone,
        onSome: (cache) =>
          Effect.promise(() => cache.match(url)).pipe(Effect.flatMap(parsedSnapshot)),
      }),
    ),
  );

const cached =
  (url: string) =>
  (snapshot: typeof Snapshot.Type): Effect.Effect<void> =>
    sharedCache.pipe(
      Effect.flatMap(
        Option.match({
          onNone: () => Effect.void,
          onSome: (cache) =>
            Schema.encodeEffect(SnapshotJson)(snapshot).pipe(
              Effect.orDie,
              Effect.flatMap((text) =>
                Effect.promise(() =>
                  cache.put(
                    url,
                    new Response(text, {
                      headers: { "cache-control": `max-age=${CACHE_SECONDS}` },
                    }),
                  ),
                ),
              ),
            ),
        }),
      ),
    );

const answerFor =
  (digest: string, url: string) =>
  (snapshot: typeof Snapshot.Type): Effect.Effect<HttpServerResponse.HttpServerResponse> => {
    if (snapshot.digest !== digest) {
      return problemAnswer(
        MISMATCH,
        url,
        "The Idempotency-Key was already used for a call with other arguments",
      );
    }
    return Effect.succeed(replayed(snapshot));
  };

type Pending = Deferred.Deferred<Option.Option<typeof Snapshot.Type>>;

/** @hime5 plover.idempotency.nothing */
const NOTHING = Option.none<typeof Snapshot.Type>();

/** @hime5 plover.idempotency.claim */
type Claim =
  | Readonly<{ status: "claimed"; pending: Pending }>
  | Readonly<{ status: "waiting"; pending: Pending }>;

const isHeld =
  (now: number) =>
  ({ expires, snapshot }: Slot): boolean =>
    expires > now || !Deferred.isDoneUnsafe(snapshot);

const isStale =
  (now: number) =>
  ([, held]: readonly [string, Slot]): boolean =>
    !isHeld(now)(held);

const pruned = (now: number): void => {
  if (slots.pipe(MutableHashMap.size) <= MOST_SLOTS) {
    return;
  }
  for (const [slot] of slots.pipe(Arr.fromIterable, Arr.filter(isStale(now)))) {
    MutableHashMap.remove(slots, slot);
  }
};

const claim = (slot: string): Effect.Effect<Claim> =>
  Effect.clockWith((clock) =>
    Effect.sync((): Claim => {
      const now = clock.currentTimeMillisUnsafe();
      const held = slots.pipe(MutableHashMap.get(slot), Option.filter(isHeld(now)));
      if (Option.isSome(held)) {
        return { status: "waiting", pending: held.value.snapshot };
      }
      pruned(now);
      const pending: Pending = Deferred.makeUnsafe();
      MutableHashMap.set(slots, slot, { expires: now + KEEP_MILLIS, snapshot: pending });
      return { status: "claimed", pending };
    }),
  );

/** @hime5 plover.idempotency.call */
interface Call {
  readonly slot: string;
  readonly digest: string;
  readonly url: string;
  readonly instance: string;
}

const ours = (call: Call, pending: Pending): boolean =>
  slots.pipe(
    MutableHashMap.get(call.slot),
    Option.exists((held) => held.snapshot === pending),
  );

const released = (call: Call, pending: Pending): Effect.Effect<void> =>
  Effect.sync(() => {
    if (ours(call, pending) && !Deferred.isDoneUnsafe(pending)) {
      MutableHashMap.remove(slots, call.slot);
    }
  }).pipe(Effect.andThen(Deferred.succeed(pending, NOTHING)), Effect.asVoid);

const kept = (call: Call, pending: Pending): Effect.Effect<void> =>
  Effect.clockWith((clock) =>
    Effect.sync(() => {
      if (ours(call, pending)) {
        MutableHashMap.set(slots, call.slot, {
          expires: clock.currentTimeMillisUnsafe() + KEEP_MILLIS,
          snapshot: pending,
        });
      }
    }),
  );

const settled =
  (call: Call, pending: Pending) =>
  (response: HttpServerResponse.HttpServerResponse): Effect.Effect<void> => {
    if (response.status >= SERVER_ERROR) {
      return released(call, pending);
    }
    return snapshotOf(call.digest)(response).pipe(
      Effect.tap((taken) => {
        const answer = Option.some(taken);
        return kept(call, pending).pipe(Effect.andThen(Deferred.succeed(pending, answer)));
      }),
      Effect.flatMap(cached(call.url)),
    );
  };

const ran = <Needs>(
  call: Call,
  pending: Pending,
  run: Effect.Effect<HttpServerResponse.HttpServerResponse, never, Needs>,
): Effect.Effect<HttpServerResponse.HttpServerResponse, never, Needs> =>
  cachedSnapshot(call.url).pipe(
    Effect.flatMap(
      Option.match({
        onNone: () => run.pipe(Effect.tap(settled(call, pending))),
        onSome: (snapshot) =>
          Deferred.succeed(pending, Option.some(snapshot)).pipe(
            Effect.andThen(answerFor(call.digest, call.instance)(snapshot)),
          ),
      }),
    ),
    Effect.onInterrupt(() => released(call, pending)),
  );

const once = <Needs>(
  call: Call,
  run: Effect.Effect<HttpServerResponse.HttpServerResponse, never, Needs>,
): Effect.Effect<HttpServerResponse.HttpServerResponse, never, Needs> =>
  Effect.flatMap(claim(call.slot), (claimed) => {
    if (claimed.status === "claimed") {
      return ran(call, claimed.pending, run);
    }
    const answered = Option.match({
      onNone: () => once(call, run),
      onSome: answerFor(call.digest, call.instance),
    });
    return Deferred.await(claimed.pending).pipe(Effect.flatMap(answered));
  });

/** @hime5 plover.idempotency.no-origin */
const NO_ORIGIN = "http://plover.invalid";

const originOf = (request: HttpServerRequest.HttpServerRequest): string =>
  HttpServerRequest.toURL(request).pipe(
    Option.map(({ origin }) => origin),
    Option.getOrElse(() => NO_ORIGIN),
  );

const callOf =
  (request: HttpServerRequest.HttpServerRequest, serviceKey: string, argsText: string) =>
  (key: string): Effect.Effect<Call> =>
    Effect.all({ client: CurrentClient, digest: digestOf(argsText) }, { concurrency: 1 }).pipe(
      Effect.map(({ client, digest }) => {
        const slot = `${client} ${serviceKey} ${key}`;
        return {
          slot,
          digest,
          url: cacheUrl(originOf(request), slot),
          instance: request.url,
        };
      }),
    );

/** @internal */
export const idempotent =
  (request: HttpServerRequest.HttpServerRequest, serviceKey: string, argsText: string) =>
  <Needs>(
    run: Effect.Effect<HttpServerResponse.HttpServerResponse, never, Needs>,
  ): Effect.Effect<HttpServerResponse.HttpServerResponse, never, Needs> =>
    Option.match(Option.fromNullishOr(request.headers[HEADER]), {
      onNone: () => run,
      onSome: (key) =>
        callOf(request, serviceKey, argsText)(key).pipe(Effect.flatMap((call) => once(call, run))),
    });
