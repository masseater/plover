import { layerTest } from "@effect/platform-node/NodeHttpServer";
import { Effect, Layer, Schema, Stream } from "effect";
import { FetchHttpClient, HttpRouter, HttpServer } from "effect/http";
import { Rpc, RpcClient, RpcGroup, RpcSerialization } from "effect/rpc";
import { expect, test } from "vite-plus/test";

import {
  Add,
  Greeter,
  Fire,
  LIVE,
  Live,
  Probe,
  REJECTION,
  SECRET,
  WATCHED,
  Watch,
  fired,
  implementations,
} from "#/shared/doubles/index.ts";

import { rpcLayer } from "./rpc-layer.ts";

const Title = Schema.Struct({ title: Schema.String });

const Nothing = Schema.Struct({});

const Mode = Schema.Struct({ mode: Schema.Literals(["ok", "fail", "die"]) });

const group = RpcGroup.make(
  Rpc.make(Probe.key, { payload: Mode, success: Schema.String, error: Schema.String }),
  Rpc.make(Live.key, { payload: Nothing, success: Schema.Finite, stream: true }),
  Rpc.make(Add.key, { payload: Title, success: Schema.String }),
  Rpc.make(Watch.key, { payload: Nothing, success: Schema.Finite, stream: true }),
  Rpc.make(Fire.key, { payload: Title }),
);

const greeter = Layer.succeed(Greeter)({ name: "test" });

const implemented = implementations.pipe(Layer.provide(greeter));

const served = HttpRouter.serve(rpcLayer).pipe(Layer.provide(implemented));

const protocol = Layer.unwrap(
  HttpServer.addressFormattedWith((origin) =>
    Effect.succeed(
      RpcClient.layerProtocolHttp({ url: `${origin}/_rpc` }).pipe(
        Layer.provide([FetchHttpClient.layer, RpcSerialization.layerNdjson]),
      ),
    ),
  ),
);

const environment = Layer.mergeAll(protocol, served).pipe(Layer.provideMerge(layerTest));

const client = RpcClient.make(group, { flatten: true });

test("a query and a streaming query answer over the Worker's RPC route with their schemas", () =>
  Effect.gen(function* queries() {
    const call = yield* client;
    const probe = yield* call(Probe.key, { mode: "ok" });
    const live = yield* Stream.runCollect(call(Live.key, {}));
    expect({ probe, live }).toStrictEqual({ probe: "ok", live: LIVE });
  }).pipe(Effect.scoped, Effect.provide(environment), Effect.runPromise));

test("a command returns its message, a message-free command only runs, and a streaming command delivers every element", () =>
  Effect.gen(function* commands() {
    const call = yield* client;
    const added = yield* call(Add.key, { title: "milk" });
    yield* call(Fire.key, { title: "logged" });
    const watched = yield* Stream.runCollect(call(Watch.key, {}));
    expect({ added, fired, watched }).toStrictEqual({
      added: "MILK",
      fired: ["logged"],
      watched: WATCHED,
    });
  }).pipe(Effect.scoped, Effect.provide(environment), Effect.runPromise));

test("a typed failure reaches the caller unchanged, and a defect is hidden behind a generic message", () =>
  Effect.gen(function* failing() {
    const call = yield* client;
    const rejected = yield* call(Probe.key, { mode: "fail" }).pipe(Effect.flip);
    const defect = yield* call(Probe.key, { mode: "die" }).pipe(Effect.exit);
    expect(rejected).toBe(REJECTION);
    expect(String(defect)).toContain("Internal server error");
    expect(String(defect)).not.toContain(SECRET);
  }).pipe(Effect.scoped, Effect.provide(environment), Effect.runPromise));
