import { methodOf } from "@r_masseater/plover-model/remote-service";
import { Context, Effect, Option } from "effect";
import { Headers } from "effect/http";
import type { HttpServerRequest } from "effect/http";

/**
 * @hime5 plover.sent-command.sent
 * @internal
 */
export interface Sent {
  readonly key: Option.Option<string>;
}

/**
 * @hime5 plover.sent-command.sent-command
 * @internal
 */
export const SentCommand = Context.Reference<Option.Option<Sent>>("plover/SentCommand", {
  defaultValue: Option.none,
});

/** @hime5 plover.sent-command.key-header */
const KEY_HEADER = "idempotency-key";

/** @internal */
export const sentWith =
  (service: unknown, { headers }: HttpServerRequest.HttpServerRequest) =>
  <Value, Failure, Needs>(
    run: Effect.Effect<Value, Failure, Needs>,
  ): Effect.Effect<Value, Failure, Needs> => {
    if (methodOf(service) !== "POST") {
      return run;
    }
    const sent = Option.some({ key: Headers.get(headers, KEY_HEADER) });
    return Effect.provideService(run, SentCommand, sent);
  };
