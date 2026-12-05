import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import { serverPageHeaders } from "@r_masseater/masseater-utils/security-headers";
import { waitForLogs, waitForSpans } from "@r_masseater/masseater-utils/vitest-otlp";
import type { ReceivedSpan } from "@r_masseater/masseater-utils/vitest-otlp";
import {
  Array as Arr,
  Duration,
  Effect,
  Option,
  Predicate,
  Record as Rec,
  Schema,
  pipe,
} from "effect";
import type { Cause } from "effect";
import { expect, test } from "vite-plus/test";

import {
  browserAdd,
  browserClicks,
  browserRefresh,
  built,
  policyViolations,
  clickedAndLeft,
  serverCodeIn,
  withMiniflare,
  withTracedMiniflare,
  workerAnswers,
} from "./todos.test.support.ts";

const NOT_FOUND = 404;
const PAGE_POLICY = serverPageHeaders({ report: "/_reports" })["Content-Security-Policy"];
const BROWSER_EXPORT_SECONDS = 20;
const BROWSER_EXPORT = Duration.seconds(BROWSER_EXPORT_SECONDS);
const VITALS = ["ttfb", "fcp", "lcp", "inp", "cls"];
const TRACE_CONTEXT = "http.request.header.traceparent";

type WaitError = Effect.Error<ReturnType<typeof waitForSpans>> | Cause.NoSuchElementError;

const Line = Schema.Struct({
  message: Schema.String,
  annotations: Schema.Record(Schema.String, Schema.Unknown),
});

type Annotations = (typeof Line.Type)["annotations"];

const decodeLine = Schema.decodeUnknownOption(Schema.fromJsonString(Line));

const decodeAttributes = Schema.decodeUnknownOption(Schema.Record(Schema.String, Schema.Unknown));

const attributeOf =
  (key: string) =>
  (annotations: Annotations): Option.Option<unknown> =>
    pipe(
      decodeAttributes(annotations["attributes"]),
      Option.flatMap((attributes) => Rec.get(attributes, key)),
    );

const hasAttribute =
  (key: string, value: unknown) =>
  (annotations: Annotations): boolean =>
    pipe(
      attributeOf(key)(annotations),
      Option.exists((found) => found === value),
    );

const fromBrowser = (
  message: string,
  where: (annotations: Annotations) => boolean,
): Effect.Effect<Annotations, WaitError> =>
  waitForLogs({
    where: ({ body }) =>
      pipe(
        decodeLine(body),
        Option.exists((line) => line.message === message && where(line.annotations)),
      ),
    timeout: BROWSER_EXPORT,
  }).pipe(
    Effect.map(Arr.flatMap(({ body }) => Option.toArray(decodeLine(body)))),
    Effect.flatMap((lines) => Effect.fromOption(Arr.head(lines))),
    Effect.map(({ annotations }) => annotations),
  );

const browserSpan = (
  name: string,
  where: (annotations: Annotations) => boolean,
): Effect.Effect<Annotations, WaitError> =>
  fromBrowser("otlp.span", (annotations) => annotations["spanName"] === name && where(annotations));

const browserEvent = (
  name: string,
  where: (annotations: Annotations) => boolean,
): Effect.Effect<Annotations, WaitError> =>
  fromBrowser("otlp.log", (annotations) => annotations["eventName"] === name && where(annotations));

const webVital = (name: string): Effect.Effect<Annotations, WaitError> =>
  browserEvent("browser.web_vital", hasAttribute("browser.web_vital.name", name));

const workerSpan = (
  where: (span: ReceivedSpan) => boolean,
): Effect.Effect<ReceivedSpan, WaitError> =>
  waitForSpans({ where }).pipe(Effect.flatMap((spans) => Effect.fromOption(Arr.head(spans))));

const pageRender = Effect.gen(function* render() {
  const request = yield* workerSpan(
    (span) => span.name === "GET" && span.attributes["url.path"] === "/",
  );
  const root = yield* workerSpan(
    (span) => span.name === "fetch" && span.spanId === request.parentSpanId,
  );
  const query = yield* workerSpan(
    (span) => span.name === "ListTodos" && span.parentSpanId === request.spanId,
  );
  return { root, request, query };
});

const restCall = Effect.gen(function* call() {
  const handler = yield* workerSpan((span) => span.name === "AddTodo");
  const request = yield* workerSpan(
    (span) => span.name === "POST" && span.spanId === handler.parentSpanId,
  );
  return { request, handler };
});

const browserTelemetry = Effect.gen(function* browser() {
  const documentLoad = yield* browserSpan("documentLoad", () => true);
  const command = yield* browserSpan("AddTodo", hasAttribute("message", "ClickedAdd"));
  const apiClient = yield* browserSpan("POST", hasAttribute("url.path", "/_api/AddTodo"));
  const click = yield* browserEvent(
    "browser.user_action.click",
    hasAttribute("browser.css_selector", "#add"),
  );
  const atom = yield* browserSpan("count/doubled", () => true);
  const vitals = yield* Effect.forEach(VITALS, webVital, { concurrency: 1 });
  const script = yield* browserEvent(
    "browser.resource_timing",
    hasAttribute("browser.resource_timing.initiator_type", "script"),
  );
  const hydrated = yield* browserSpan("plover.hydrate", () => true);
  const hidden = yield* browserEvent("browser.page.hide", () => true);
  return { documentLoad, command, apiClient, click, atom, vitals, script, hydrated, hidden };
});

const buildTelemetry = Effect.gen(function* build() {
  const app = yield* workerSpan((span) => span.name === "plover.build");
  const prerendered = yield* workerSpan(
    (span) => span.name === "plover.prerender" && span.traceId === app.traceId,
  );
  const file = yield* workerSpan(
    (span) =>
      span.name === "plover.build.file" &&
      span.traceId === app.traceId &&
      span.attributes["plover.build.side"] === "client",
  );
  return { app, prerendered, file };
});

const EVERY_VITAL = pipe(
  VITALS,
  Arr.map(() => true),
);

const isCount =
  (key: string) =>
  (annotations: Annotations): boolean =>
    pipe(attributeOf(key)(annotations), Option.exists(Predicate.isNumber));

const measured = ({
  vitals,
  hydrated,
  hidden,
}: Readonly<{
  vitals: readonly Annotations[];
  hydrated: Annotations;
  hidden: Annotations;
}>): Readonly<{
  attributed: readonly boolean[];
  sized: boolean;
  device: boolean;
  dwell: boolean;
}> => ({
  attributed: pipe(
    vitals,
    Arr.map((vital) => Predicate.isString(vital["body"])),
  ),
  sized: isCount("plover.ssr.state_bytes")(hydrated),
  device:
    isCount("browser.viewport.width")(hydrated) && isCount("browser.hardware_concurrency")(hidden),
  dwell: isCount("browser.page.visible_duration")(hidden),
});

test("a query, a command and an HTTP route written next to the app run in the Worker, and the browser reaches them at REST URLs", () =>
  Effect.gen(function* fullStack() {
    yield* built;
    const serverCode = yield* serverCodeIn;
    const miniflare = yield* withMiniflare;
    const url = yield* Effect.promise(() => miniflare.ready);
    const answers = yield* workerAnswers(miniflare);
    const browser = yield* browserClicks(url);

    expect({ serverCode, answers, browser, violations: policyViolations() }).toStrictEqual({
      serverCode: { client: false, worker: true },
      answers: {
        rendered: true,
        missing: NOT_FOUND,
        missingPage: true,
        api: ["first"],
        policy: PAGE_POLICY,
        prerendered: { file: true, served: true, policy: PAGE_POLICY },
      },
      browser: { todos: ["first", "second"], doubled: ["4"] },
      violations: [],
    });
  }).pipe(Effect.scoped, Effect.provide(nodeServices), Effect.runPromise));

test("the framework traces a page load and a click from the browser through the Worker without app code", () =>
  Effect.gen(function* traced() {
    yield* built;
    const miniflare = yield* withTracedMiniflare;
    const url = yield* Effect.promise(() => miniflare.ready);
    yield* clickedAndLeft(url);
    const { render, rest, browser } = yield* Effect.all(
      { render: pageRender, rest: restCall, browser: browserTelemetry },
      { concurrency: 1 },
    );

    expect(render).toMatchObject({
      root: { traceId: render.request.traceId },
      request: { attributes: { "http.route": "*", "http.response.status_code": 200 } },
      query: { traceId: render.request.traceId },
    });
    expect(rest).toMatchObject({
      request: {
        attributes: { "http.route": "/_api/AddTodo", "http.response.status_code": 200 },
      },
      handler: { traceId: rest.request.traceId },
    });
    expect(browser).toMatchObject({
      documentLoad: { service: "plover-todo" },
      command: { scope: "effect", attributes: { path: "/TodosPage", message: "ClickedAdd" } },
      apiClient: { traceId: browser.command["traceId"] },
      click: { service: "plover-todo" },
      atom: { service: "plover-todo", scope: "effect" },
      vitals: pipe(
        VITALS,
        Arr.map((name) => ({ attributes: { "browser.web_vital.name": name } })),
      ),
      script: { service: "plover-todo" },
      hydrated: {
        attributes: {
          "plover.ssr.deferred_query_count": 0,
          "plover.ssr.static": false,
        },
      },
      hidden: { attributes: { "browser.page.persisted": false } },
    });
    expect(measured(browser)).toStrictEqual({
      attributed: EVERY_VITAL,
      sized: true,
      device: true,
      dwell: true,
    });
    expect(rest.request.attributes[TRACE_CONTEXT]).toContain(browser.command["traceId"]);
  }).pipe(Effect.scoped, Effect.provide(nodeServices), Effect.runPromise));

test("plover traces its own build: the prerender of each page and the size of each output file", () =>
  Effect.gen(function* measuredBuild() {
    yield* built;
    const { app, prerendered, file } = yield* buildTelemetry;

    expect({
      totals: Predicate.isNumber(app.attributes["plover.build.client.bytes"]),
      page: Predicate.isString(prerendered.attributes["url.path"]),
      html: Predicate.isNumber(prerendered.attributes["plover.prerender.html_bytes"]),
      file: Predicate.isNumber(file.attributes["plover.build.file.bytes"]),
    }).toStrictEqual({ totals: true, page: true, html: true, file: true });
  }).pipe(Effect.runPromise));

test("invalidating a Reactivity key from a command makes the page's queries fetch again", () =>
  Effect.gen(function* invalidated() {
    yield* built;
    const miniflare = yield* withMiniflare;
    const url = yield* Effect.promise(() => miniflare.ready);
    const { before, after } = yield* browserRefresh(url);

    expect(after).toBeGreaterThan(before);
  }).pipe(Effect.scoped, Effect.provide(nodeServices), Effect.runPromise));

test("a command answers the queries it invalidates in its own response, so the page sends no second request", () =>
  Effect.gen(function* singleFlight() {
    yield* built;
    const miniflare = yield* withMiniflare;
    const url = yield* Effect.promise(() => miniflare.ready);
    const added = yield* browserAdd(url);

    expect(added).toStrictEqual({ calls: 0, todos: ["first", "second"] });
  }).pipe(Effect.scoped, Effect.provide(nodeServices), Effect.runPromise));
