import { ProbeListener, detect, sentencesOf } from "@r_masseater/injection-bisect";
import type {
  InjectionJudge,
  openRouterPerRequest,
  withApiKey,
} from "@r_masseater/injection-bisect";
import { Cause, Clock, Effect, Queue, Stream } from "effect";
import type { Context } from "effect";

import type { InspectEvent } from "#/inspection/index.ts";

type ProbeEvent = Parameters<Context.Service.Shape<typeof ProbeListener>>[0];

type Unreadable = NonNullable<Parameters<typeof detect>[1]["unreadable"]>[number];

/** @hime5 injection-bisect-demo.inspect-events.finished */
type Finished =
  | {
      readonly type: "done";
      readonly detection: Extract<InspectEvent, { type: "done" }>["detection"];
    }
  | { readonly type: "failed"; readonly reason: string };

/** @hime5 injection-bisect-demo.inspect-events.request */
export interface Request {
  readonly text: string;
  readonly apiKey: string;
  readonly model: string;
  readonly format: string;
  readonly unreadable: readonly Unreadable[];
}

/** @hime5 injection-bisect-demo.inspect-events.judging */
export interface Judging {
  readonly openRouterPerRequest: typeof openRouterPerRequest;
  readonly withApiKey: typeof withApiKey;
}

/** @hime5 injection-bisect-demo.inspect-events.planned */
type Planned = Readonly<{ type: "planned"; sentences: number }>;

/** @hime5 injection-bisect-demo.inspect-events.start */
const START = 0;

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

const failedOf = (cause: Cause.Cause<unknown>): InspectEvent => ({
  type: "failed",
  reason: cause.pipe(Cause.pretty),
  at: START,
});

/** @stability experimental */
export const inspectEvents = (
  request: Readonly<Request>,
  { openRouterPerRequest, withApiKey }: Judging,
): Stream.Stream<InspectEvent> =>
  Stream.callback<InspectEvent, never, InjectionJudge>((queue) =>
    Effect.gen(function* emit() {
      const startedAt = yield* Clock.currentTimeMillis;
      const push = (event: Planned | ProbeEvent | Finished): Effect.Effect<void> =>
        Clock.currentTimeMillis.pipe(
          Effect.flatMap((now) => Queue.offer(queue, { ...event, at: now - startedAt })),
          Effect.asVoid,
        );
      yield* push({ type: "planned", sentences: sentencesOf(request).length });
      const last = yield* finish(request).pipe(Effect.provideService(ProbeListener, push));
      yield* push(last);
      yield* Queue.end(queue);
    }).pipe(withApiKey(request.apiKey)),
  ).pipe(
    Stream.provide(openRouterPerRequest),
    Stream.catchCause((cause) => cause.pipe(failedOf, Stream.succeed)),
  );
