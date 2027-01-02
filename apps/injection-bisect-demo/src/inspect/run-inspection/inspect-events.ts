import { ProbeListener, detect, sentencesOf } from "@r_masseater/injection-bisect";
import type {
  InjectionJudge,
  openRouterPerRequest,
  withApiKey,
} from "@r_masseater/injection-bisect";
import { Cause, Clock, Effect, Queue, Stream } from "effect";
import type { Context } from "effect";

import { OPEN_ROUTER_ORIGIN } from "#/config/index.ts";
import type { InspectEvent, ReadDocument } from "#/inspect/inspection/index.ts";

type ProbeEvent = Parameters<Context.Service.Shape<typeof ProbeListener>>[0];

/** @hime5 injection-bisect-demo.inspect-events.finished */
type Finished =
  | {
      readonly type: "done";
      readonly detection: Extract<InspectEvent, { type: "done" }>["detection"];
    }
  | { readonly type: "failed"; readonly reason: string };

/**
 * @hime5 injection-bisect-demo.inspect-events.request
 * @stability experimental
 */
export interface Request extends ReadDocument {
  readonly apiKey: string;
  readonly model: string;
}

/**
 * @hime5 injection-bisect-demo.inspect-events.judging
 * @stability experimental
 */
export interface Judging {
  readonly openRouterPerRequest: typeof openRouterPerRequest;
  readonly withApiKey: typeof withApiKey;
}

/** @hime5 injection-bisect-demo.inspect-events.planned */
type Planned = Readonly<{ type: "planned"; sentences: number }>;

const finish = ({
  text,
  model,
  format,
  unreadable,
}: Readonly<Request>): Effect.Effect<Finished, never, InjectionJudge> =>
  detect(text, { model, format, unreadable }).pipe(
    Effect.map((detection): Finished => ({ type: "done", detection })),
    Effect.catchTag("JudgeError", ({ reason }) =>
      Effect.succeed<Finished>({ type: "failed", reason }),
    ),
  );

const since = (startedAt: number): Effect.Effect<number> =>
  Clock.currentTimeMillis.pipe(Effect.map((now) => now - startedAt));

const failedAfter =
  (startedAt: number) =>
  (cause: Cause.Cause<unknown>): Stream.Stream<InspectEvent> =>
    since(startedAt).pipe(
      Effect.map((at): InspectEvent => ({ type: "failed", reason: Cause.pretty(cause), at })),
      Stream.fromEffect,
    );

const eventsSince =
  (request: Readonly<Request>, { openRouterPerRequest, withApiKey }: Judging) =>
  (startedAt: number): Stream.Stream<InspectEvent> =>
    Stream.callback<InspectEvent, never, InjectionJudge>((queue) =>
      Effect.gen(function* emit() {
        const push = (event: Planned | ProbeEvent | Finished): Effect.Effect<void> =>
          since(startedAt).pipe(
            Effect.flatMap((at) => Queue.offer(queue, { ...event, at })),
            Effect.asVoid,
          );
        yield* push({ type: "planned", sentences: sentencesOf(request).length });
        const last = yield* finish(request).pipe(Effect.provideService(ProbeListener, push));
        yield* push(last);
        yield* Queue.end(queue);
      }).pipe(withApiKey(request.apiKey)),
    ).pipe(
      Stream.provide(openRouterPerRequest({ url: `${OPEN_ROUTER_ORIGIN}/api/v1` })),
      Stream.catchCause(failedAfter(startedAt)),
    );

/** @stability experimental */
export const inspectEvents = (
  request: Readonly<Request>,
  judging: Judging,
): Stream.Stream<InspectEvent> => {
  const events = eventsSince(request, judging);
  return Clock.currentTimeMillis.pipe(Effect.map(events), Stream.unwrap);
};
