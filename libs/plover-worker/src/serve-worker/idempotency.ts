import { WorkerExecutionContext } from "@alchemy.run/cloudflare/Workers/WorkerRuntime";
import { CurrentClient } from "@r_masseater/plover-model/access.ts";
import { LimitExceeded } from "@r_masseater/plover-model/limit-errors.ts";
import { RuntimeContext } from "alchemy/RuntimeContext";
import {
  Array as Arr,
  Deferred,
  Effect,
  MutableHashMap,
  Option,
  Predicate,
  Record as Rec,
  Schedule,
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

/** @hime5 plover.idempotency.ask-again */
const ASK_AGAIN = "50 millis";

/** @hime5 plover.idempotency.most-asks */
const MOST_ASKS = 600;

/** @hime5 plover.idempotency.first-error */
const FIRST_ERROR = 400;

/** @hime5 plover.idempotency.conflict */
const CONFLICT = 409;

/** @hime5 plover.idempotency.mismatch */
const MISMATCH = 422;

/** @hime5 plover.idempotency.out-of-time */
const OUT_OF_TIME = 504;

/** @hime5 plover.idempotency.final-errors */
const FINAL_ERRORS = [CONFLICT, MISMATCH, OUT_OF_TIME];

/** @hime5 plover.idempotency.snapshot */
const Snapshot = Schema.Struct({
  digest: Schema.String,
  status: Schema.Finite,
  headers: Schema.Record(Schema.String, Schema.String),
  body: Schema.String,
});

/** @hime5 plover.idempotency.kept */
type Kept = Readonly<{ status: "kept"; expires: number; snapshot: typeof Snapshot.Type }>;

/** @hime5 plover.idempotency.slot */
type Slot = Readonly<{ status: "running" }> | Kept;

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

/** @hime5 plover.idempotency.cache-lost */
const CACHE_LOST = "the shared cache of idempotent answers failed";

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
    Effect.tapCause((cause) => Effect.logWarning(CACHE_LOST, cause)),
    Effect.catchCause(() => Effect.succeedNone),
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
      Effect.catchCause((cause) => Effect.logWarning(CACHE_LOST, cause)),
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

/** @hime5 plover.idempotency.answer */
type Answer = HttpServerResponse.HttpServerResponse;

const isHeld =
  (now: number) =>
  (slot: Slot): boolean =>
    slot.status === "running" || slot.expires > now;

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

const claim = (slot: string): Effect.Effect<Option.Option<Slot>> =>
  Effect.clockWith((clock) =>
    Effect.sync(() => {
      const now = clock.currentTimeMillisUnsafe();
      const held = slots.pipe(MutableHashMap.get(slot), Option.filter(isHeld(now)));
      if (Option.isNone(held)) {
        pruned(now);
        MutableHashMap.set(slots, slot, { status: "running" });
      }
      return held;
    }),
  );

/** @hime5 plover.idempotency.call */
interface Call {
  readonly slot: string;
  readonly digest: string;
  readonly url: string;
  readonly instance: string;
}

const released = ({ slot }: Call): Effect.Effect<void> =>
  Effect.sync(() => {
    if (
      slots.pipe(
        MutableHashMap.get(slot),
        Option.exists(({ status }) => status === "running"),
      )
    ) {
      MutableHashMap.remove(slots, slot);
    }
  });

const kept =
  ({ slot }: Call) =>
  (snapshot: typeof Snapshot.Type): Effect.Effect<void> =>
    Effect.clockWith((clock) =>
      Effect.sync(() => {
        const expires = clock.currentTimeMillisUnsafe() + KEEP_MILLIS;
        MutableHashMap.set(slots, slot, { status: "kept", expires, snapshot });
      }),
    );

const isFinal = ({ status }: Answer): boolean =>
  status < FIRST_ERROR || Arr.contains(FINAL_ERRORS, status);

const settled =
  (call: Call) =>
  (response: Answer): Effect.Effect<void> => {
    if (!isFinal(response)) {
      return Effect.void;
    }
    return snapshotOf(call.digest)(response).pipe(
      Effect.tap(kept(call)),
      Effect.flatMap(cached(call.url)),
    );
  };

const ran = <Needs>(
  call: Call,
  run: Effect.Effect<Answer, never, Needs>,
): Effect.Effect<Answer, never, Needs> =>
  cachedSnapshot(call.url).pipe(
    Effect.flatMap(
      Option.match({
        onNone: () => run.pipe(Effect.tap(settled(call))),
        onSome: (snapshot) =>
          kept(call)(snapshot).pipe(
            Effect.andThen(answerFor(call.digest, call.instance)(snapshot)),
          ),
      }),
    ),
    Effect.ensuring(released(call)),
  );

const outlived = <Needs>(
  run: Effect.Effect<unknown, never, Needs>,
): Effect.Effect<void, never, Needs> =>
  Effect.serviceOption(RuntimeContext).pipe(
    Effect.flatMap(
      Option.match({
        onNone: () => Effect.forkDetach(run).pipe(Effect.asVoid),
        onSome: (runtime) =>
          WorkerExecutionContext.pipe(
            Effect.flatMap((live) => live.waitUntil(run)),
            Effect.provideService(RuntimeContext, runtime),
          ),
      }),
    ),
  );

/** @hime5 plover.idempotency.turn */
type Turn = Slot | Readonly<{ status: "started"; answer: Deferred.Deferred<Answer> }>;

const started = <Needs>(
  call: Call,
  run: Effect.Effect<Answer, never, Needs>,
): Effect.Effect<Turn, never, Needs> =>
  Deferred.make<Answer>().pipe(
    Effect.tap((answer) => ran(call, run).pipe(Deferred.into(answer), outlived)),
    Effect.map((answer) => ({ status: "started", answer })),
  );

const turnOf = <Needs>(
  call: Call,
  run: Effect.Effect<Answer, never, Needs>,
): Effect.Effect<Turn, never, Needs> =>
  claim(call.slot).pipe(
    Effect.flatMap(Option.match({ onNone: () => started(call, run), onSome: Effect.succeed })),
    Effect.uninterruptible,
  );

const answered =
  (call: Call) =>
  (turn: Turn): Effect.Effect<Answer> => {
    if (turn.status === "started") {
      return Deferred.await(turn.answer);
    }
    if (turn.status === "running") {
      return Effect.die(LimitExceeded.make({ kind: "time" }));
    }
    return answerFor(call.digest, call.instance)(turn.snapshot);
  };

const once = <Needs>(
  call: Call,
  run: Effect.Effect<Answer, never, Needs>,
): Effect.Effect<Answer, never, Needs> =>
  turnOf(call, run).pipe(
    Effect.repeat({
      while: ({ status }) => status === "running",
      times: MOST_ASKS,
      schedule: Schedule.spaced(ASK_AGAIN),
    }),
    Effect.flatMap(answered(call)),
  );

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
  <Needs>(run: Effect.Effect<Answer, never, Needs>): Effect.Effect<Answer, never, Needs> =>
    Option.match(Option.fromNullishOr(request.headers[HEADER]), {
      onNone: () => run,
      onSome: (key) =>
        callOf(request, serviceKey, argsText)(key).pipe(Effect.flatMap((call) => once(call, run))),
    });
