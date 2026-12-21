import { createRequire } from "node:module";

import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import { Effect, FileSystem, Layer, Option, Path, pipe } from "effect";
import { HttpRouter, HttpServerResponse } from "effect/http";
import { expect, test } from "vite-plus/test";

import { STAGE_STYLE, pageHeadersOf, pageSecurityFor, pageSourcesOf } from "./page-security.ts";

/** @hime5 plover.page-security.test.video */
const VIDEO = "https://embed.example";

/** @hime5 plover.page-security.test.thumbnails */
const THUMBNAILS = "https://i.example";

/** @hime5 plover.page-security.test.reports */
const REPORTS = "/_reports";

/** @hime5 plover.page-security.test.rules */
const RULES = "/_speculation-rules";

/** @hime5 plover.page-security.test.default-style */
const DEFAULT_STYLE = /const defaultStyle = `(?<sheet>[\s\S]*?)`;/u;

/** @hime5 plover.page-security.test.page */
const page = HttpRouter.add("GET", "/*", HttpServerResponse.html("<p>page</p>"));

const policyOf = (
  layer: Layer.Layer<never, never, HttpRouter.HttpRouter>,
): Effect.Effect<Headers> =>
  Effect.acquireUseRelease(
    Effect.sync(() => HttpRouter.toWebHandler(Layer.merge(page, layer), { disableLogger: true })),
    ({ handler }) =>
      Effect.promise(() => handler(new Request("https://app.example/"))).pipe(
        Effect.map((response) => response.headers),
      ),
    ({ dispose }) => Effect.promise(dispose),
  );

test("the sources every app declares are joined into one set", () => {
  expect(
    pageSourcesOf([{ csp: { image: [THUMBNAILS] } }, { csp: { frame: [VIDEO] } }, {}]),
  ).toStrictEqual({
    image: [THUMBNAILS],
    frame: [VIDEO],
    style: [STAGE_STYLE],
    report: REPORTS,
  });
});

test("an app that computes in the browser declares its scripts, styles, workers and connections", () => {
  const WASM = "'wasm-unsafe-eval'";
  const STYLE = "'sha256-backdrop'";
  const WORKER = "blob:";
  const MODEL = "https://model.example";

  expect(
    pageSourcesOf([
      { csp: { script: [WASM], style: [STYLE] } },
      { csp: { worker: [WORKER], connect: [MODEL] } },
    ]),
  ).toStrictEqual({
    script: [WASM],
    style: [STYLE, STAGE_STYLE],
    worker: [WORKER],
    connect: [MODEL],
    report: REPORTS,
  });
});

test("a page of an app that embeds a video is allowed to frame it and is not cross-origin isolated", () =>
  Effect.gen(function* embedding() {
    const headers = yield* policyOf(
      pageSecurityFor([{ csp: { frame: [VIDEO], image: [THUMBNAILS] } }]),
    );

    expect(headers.get("content-security-policy")).toContain(`frame-src ${VIDEO}`);
    expect(headers.get("content-security-policy")).toContain(THUMBNAILS);
    expect(headers.has("cross-origin-embedder-policy")).toBe(false);
  }).pipe(Effect.runPromise));

test("a page of an app that declares nothing keeps the strict policy with credentialless isolation", () =>
  Effect.gen(function* strict() {
    const headers = yield* policyOf(pageSecurityFor([{}]));

    expect(headers.get("content-security-policy")).not.toContain("frame-src");
    expect(headers.get("cross-origin-embedder-policy")).toBe("credentialless");
  }).pipe(Effect.runPromise));

test("apps that declare no sources leave every directive but the backdrop style to the strict default", () => {
  expect(pageSourcesOf([{}, { csp: {} }])).toStrictEqual({
    style: [STAGE_STYLE],
    report: REPORTS,
  });
});

test("every page tells the browser to send its reports, CSP violations included, to plover", () =>
  Effect.gen(function* reporting() {
    const headers = yield* policyOf(pageSecurityFor([{}]));

    expect(headers.get("reporting-endpoints")).toBe(`default="${REPORTS}"`);
    expect(headers.get("content-security-policy")).toContain("report-to default");
  }).pipe(Effect.runPromise));

test("a page refuses every string a script would parse as HTML or run as code", () =>
  Effect.gen(function* trusted() {
    const headers = yield* policyOf(pageSecurityFor([{}]));
    const policy = headers.get("content-security-policy");

    expect(policy).toContain("require-trusted-types-for 'script'");
    expect(policy).toContain("trusted-types default");
    expect(pageHeadersOf([{}])["Content-Security-Policy"]).toBe(policy);
  }).pipe(Effect.runPromise));

/** @hime5 plover.page-security.test.missing */
const MISSING = 404;

/** @hime5 plover.page-security.test.known */
const known = HttpRouter.add("GET", "/known", HttpServerResponse.text("known"));

test("a path no route answers still carries the page policy with its 404", () =>
  Effect.gen(function* missing() {
    const { handler, dispose } = HttpRouter.toWebHandler(
      Layer.merge(known, pageSecurityFor([{}])),
      {
        disableLogger: true,
      },
    );
    const response = yield* Effect.promise(() =>
      handler(new Request("https://app.example/missing")),
    );
    yield* Effect.promise(dispose);

    expect(response.status).toBe(MISSING);
    expect(response.headers.has("content-security-policy")).toBe(true);
    expect(response.headers.has("strict-transport-security")).toBe(true);
    expect(response.headers.has("permissions-policy")).toBe(true);
  }).pipe(Effect.runPromise));

test("a published app's pages name the speculation rules file and other apps' do not", () => {
  expect(pageSourcesOf([{ published: true }])).toStrictEqual({
    style: [STAGE_STYLE],
    speculationRules: RULES,
    report: REPORTS,
  });
  expect(pageSourcesOf([{ published: false }])).toStrictEqual({
    style: [STAGE_STYLE],
    report: REPORTS,
  });
});

test("the headers for a published app's pages sent outside plover point at its speculation rules", () => {
  const headers = pageHeadersOf([{ csp: { frame: [VIDEO] }, published: true }]);

  expect(headers["Speculation-Rules"]).toBe(`"${RULES}"`);
  expect(headers["Content-Security-Policy"]).not.toContain("speculation");
  expect(headers["Content-Security-Policy"]).toContain(`frame-src ${VIDEO}`);
  expect(headers["Reporting-Endpoints"]).toBe(`default="${REPORTS}"`);
});

test("every page allows the style sheet that the backdrop shader of Stage adds", () =>
  Effect.gen(function* shader() {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const entry = createRequire(import.meta.url).resolve("@paper-design/shaders");
    const source = yield* fs.readFileString(path.join(path.dirname(entry), "shader-mount.js"));
    const sheet = pipe(
      Option.fromNullishOr(DEFAULT_STYLE.exec(source)),
      Option.flatMapNullishOr((found) => found.groups),
      Option.flatMapNullishOr((groups) => groups["sheet"]),
      Option.getOrElse(() => ""),
    );
    const digest = yield* Effect.promise(() =>
      crypto.subtle.digest("SHA-256", new TextEncoder().encode(sheet)),
    );
    const encoded = btoa(String.fromCodePoint(...new Uint8Array(digest)));

    expect(STAGE_STYLE).toBe(`'sha256-${encoded}'`);
  }).pipe(Effect.provide(nodeServices), Effect.runPromise));
