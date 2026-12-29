import { layerTest } from "@effect/platform-node/NodeHttpServer";
import { liveMarker } from "@r_masseater/plover/harness";
import { Effect, Exit, Layer, Stream } from "effect";
import { HttpRouter, HttpServer, HttpServerResponse } from "effect/http";
import { expect, test } from "vite-plus/test";

import { answered, inChrome, open, walked } from "./browser-walk.ts";

/** @hime5 production-probe.browser-walk.test.page */
const PAGE = `<!doctype html><html ${liveMarker()}><script>
const cut = new AbortController();
fetch("/endless", { signal: cut.signal }).then(() => cut.abort());
</script></html>`;

/** @hime5 production-probe.browser-walk.test.pages */
const pages = HttpRouter.add("GET", "/", HttpServerResponse.html(PAGE));

/** @hime5 production-probe.browser-walk.test.unfinished */
const UNFINISHED = Stream.make("a").pipe(Stream.concat(Stream.never), Stream.encodeText);

/** @hime5 production-probe.browser-walk.test.endless */
const endless = HttpRouter.add("GET", "/endless", HttpServerResponse.stream(UNFINISHED));

/** @hime5 production-probe.browser-walk.test.steps */
const STEPS = [open("", answered("/endless"))];

/** @hime5 production-probe.browser-walk.test.environment */
const environment = Layer.mergeAll(pages, endless).pipe(
  HttpRouter.serve,
  Layer.provideMerge(layerTest),
);

test("a request that the page stops reading after its response counts as answered", () =>
  Effect.gen(function* walk() {
    const origin = yield* HttpServer.addressFormattedWith(Effect.succeed);
    const chrome = yield* inChrome;
    const url = (path: string): string => new URL(path, origin).href;
    const exit = yield* walked(chrome, url, { steps: STEPS }).pipe(Effect.exit);

    expect(Exit.isSuccess(exit)).toBe(true);
  }).pipe(Effect.scoped, Effect.provide(environment), Effect.runPromise));
