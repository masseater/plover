import { layerTest } from "@effect/platform-node/NodeHttpServer";
import {
  DRIP_MODE,
  Drip,
  Greeter,
  LIVE,
  Live,
  REJECTION,
  SECRET,
  WATCHED,
  Watch,
  implementations,
} from "@r_masseater/plover-model/doubles";
import { Effect, Layer, Schema, Stream } from "effect";
import { FetchHttpClient, HttpRouter, HttpServer } from "effect/http";
import { Rpc, RpcClient, RpcGroup, RpcSerialization } from "effect/rpc";
import { expect, test } from "vite-plus/test";

import { rpcLayer } from "./rpc-layer.ts";

/** @hime5 plover.rpc-layer.test.nothing */
const Nothing = Schema.Struct({});

/** @hime5 plover-worker.serve-rpc.rpc-layer-test.mode */
const Mode = Schema.Struct({ mode: Schema.Enum(DRIP_MODE) });

/** @hime5 plover.rpc-layer.test.drip-error */
const DripError = Schema.Union([Schema.String, Schema.Struct({ email: Schema.String })]);

/** @hime5 plover.rpc-layer.test.group */
const group = RpcGroup.make(
  Rpc.make(Live.key, { payload: Nothing, success: Schema.Finite, stream: true }),
  Rpc.make(Watch.key, { payload: Nothing, success: Schema.Finite, stream: true }),
  Rpc.make(Drip.key, { payload: Mode, success: Schema.Finite, error: DripError, stream: true }),
);

/** @hime5 plover.rpc-layer.test.greeter */
const greeter = Layer.succeed(Greeter)({ name: "test" });

/** @hime5 plover.rpc-layer.test.implemented */
const implemented = implementations.pipe(Layer.provide(greeter));

/** @hime5 plover.rpc-layer.test.served */
const served = HttpRouter.serve(rpcLayer).pipe(Layer.provide(implemented));

/** @hime5 plover.rpc-layer.test.protocol */
const protocol = Layer.unwrap(
  HttpServer.addressFormattedWith((origin) =>
    Effect.succeed(
      RpcClient.layerProtocolHttp({ url: `${origin}/_rpc` }).pipe(
        Layer.provide([FetchHttpClient.layer, RpcSerialization.layerNdjson]),
      ),
    ),
  ),
);

/** @hime5 plover.rpc-layer.test.environment */
const environment = Layer.mergeAll(protocol, served).pipe(Layer.provideMerge(layerTest));

/** @hime5 plover.rpc-layer.test.client */
const client = RpcClient.make(group, { flatten: true });

test("a streaming query and a streaming command deliver every element over the Worker's RPC route", () =>
  Effect.gen(function* streams() {
    const call = yield* client;
    const live = yield* Stream.runCollect(call(Live.key, {}));
    const watched = yield* Stream.runCollect(call(Watch.key, {}));

    expect({ live, watched }).toStrictEqual({ live: LIVE, watched: WATCHED });
  }).pipe(Effect.scoped, Effect.provide(environment), Effect.runPromise));

test("a stream's typed failure reaches the caller unchanged, and its defect is hidden behind a generic message", () =>
  Effect.gen(function* failing() {
    const call = yield* client;
    const rejected = yield* Stream.runCollect(call(Drip.key, { mode: "fail" })).pipe(Effect.flip);
    const defect = yield* Stream.runCollect(call(Drip.key, { mode: "die" })).pipe(Effect.exit);

    expect(rejected).toBe(REJECTION);
    expect(String(defect)).toContain("Internal server error");
    expect(String(defect)).not.toContain(SECRET);
  }).pipe(Effect.scoped, Effect.provide(environment), Effect.runPromise));

test("a pii field of a stream's typed failure reaches the caller as [REDACTED]", () =>
  Effect.gen(function* redacted() {
    const call = yield* client;
    const rejected = yield* Stream.runCollect(call(Drip.key, { mode: "known" })).pipe(Effect.flip);

    expect(rejected).toStrictEqual({ email: "[REDACTED]" });
  }).pipe(Effect.scoped, Effect.provide(environment), Effect.runPromise));
