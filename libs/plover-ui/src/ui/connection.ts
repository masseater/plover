import { Stream } from "effect";
import { Subscription } from "effect/ui";

/** @hime5 plover.shell.connection */
const CONNECTION = "plover/connection";

const connectionChanges = (): Stream.Stream<boolean> =>
  Stream.mergeAll(
    [
      Stream.fromEventListener(globalThis, "online").pipe(Stream.as(true)),
      Stream.fromEventListener(globalThis, "offline").pipe(Stream.as(false)),
    ],
    { concurrency: "unbounded" },
  ).pipe(Stream.prepend([globalThis.navigator.onLine]));

/** @internal */
export const connection = <Msg>(
  toMessage: (online: boolean) => Msg,
): Subscription.Subscription<Msg> =>
  Subscription.make(CONNECTION, Stream.suspend(connectionChanges).pipe(Stream.map(toMessage)));
