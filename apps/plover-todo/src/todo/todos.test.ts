import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import { serverPageHeaders } from "@r_masseater/workers-otel/security-headers";
import { clearTelemetry, waitForLogs, waitForSpans } from "@r_masseater/workers-otel/vitest-otlp";
import type { receivedSpans } from "@r_masseater/workers-otel/vitest-otlp";
import {
  Array as Arr,
  Duration,
  Effect,
  Option,
  Predicate,
  pipe,
  Schema,
  Record as Rec,
  String as Str,
  FileSystem,
  Path,
} from "effect";
import type { Cause, Scope, PlatformError } from "effect";
import type { Miniflare } from "miniflare";
import type { Page, Browser } from "playwright-core";
import { expect, test } from "vite-plus/test";

import { TodoStore } from "./todo-store.ts";

type ReceivedSpan = Effect.Success<typeof receivedSpans>[number];

const { appRoot, built, withMiniflare, withTracedMiniflare, withBrowser } = ploverTodo;

/** @hime5 plover-todo.todos.test.command */
const COMMAND = {
  scope: "effect",
  attributes: {
    path: "/Plover/DirectionProvider[]/ToastProvider[]/TodosPage[page]",
    message: "ClickedAdd",
  },
};

/** @hime5 plover-todo.todos.test.vitals */
const VITALS = ["ttfb", "fcp", "lcp", "inp", "cls"];

/** @hime5 plover-todo.todos.test.every-vital */
const EVERY_VITAL = pipe(
  VITALS,
  Arr.map(() => true),
);

/** @hime5 plover-todo.todos.test.line */
const Line = Schema.Struct({
  message: Schema.String,
  annotations: Schema.Record(Schema.String, Schema.Unknown),
});

const decodeLine = Schema.decodeUnknownOption(Schema.fromJsonString(Line));

type Annotations = (typeof Line.Type)["annotations"];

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

/** @hime5 plover-todo.todos.test.settle-milliseconds */
const SETTLE_MILLISECONDS = 1500;

/** @hime5 plover-todo.todos.test.list-call */
const LIST_CALL = "/_api/ListTodos";

const listCallsOf = (page: Page): Effect.Effect<() => number> =>
  Effect.sync(() => {
    const urls: string[] = [];
    page.on("request", (request) => {
      urls.push(request.url());
    });
    return () => pipe(urls, Arr.filter(Str.includes(LIST_CALL)), Arr.length);
  });

const shown = (page: Page, selector: string, text = "second"): Effect.Effect<void> =>
  Effect.promise(() => page.locator(selector).filter({ hasText: text }).waitFor());

const clicked = (page: Page): Effect.Effect<readonly string[]> =>
  Effect.promise(() => page.click("#add")).pipe(
    Effect.andThen(shown(page, "#added")),
    Effect.andThen(shown(page, "#todos li")),
    Effect.andThen(Effect.promise(() => page.locator("#todos li span").allTextContents())),
  );

const browserAdd = (
  url: URL,
): Effect.Effect<Readonly<{ calls: number; todos: readonly string[] }>> =>
  Effect.gen(function* add() {
    const browser = yield* withBrowser;
    const page = yield* Effect.promise(() => browser.newPage());
    yield* Effect.promise(() => page.goto(url.href, { waitUntil: "networkidle" }));
    yield* Effect.sleep(SETTLE_MILLISECONDS);
    const listCalls = yield* listCallsOf(page);
    const todos = yield* clicked(page);
    yield* Effect.sleep(SETTLE_MILLISECONDS);
    return { calls: listCalls(), todos };
  }).pipe(Effect.scoped);

/** @hime5 plover-todo.todos.test.policy-violation */
const POLICY_VIOLATION = "Content Security Policy";

/** @hime5 plover-todo.todos.test.violations */
const violations: string[] = [];

const watched = (page: Page): Page =>
  page.on("console", (message) => {
    if (pipe(message.text(), Str.includes(POLICY_VIOLATION))) {
      violations.push(message.text());
    }
  });

const opened = (browser: Browser, url: URL): Effect.Effect<Page> =>
  Effect.promise(() => browser.newPage()).pipe(
    Effect.map(watched),
    Effect.tap((page) => Effect.promise(() => page.goto(url.href, { waitUntil: "networkidle" }))),
  );

const bumpedTwice = (page: Page): Effect.Effect<readonly string[]> =>
  Effect.promise(() => page.click("#bump")).pipe(
    Effect.andThen(shown(page, "#doubled", "2")),
    Effect.andThen(Effect.promise(() => page.click("#bump"))),
    Effect.andThen(shown(page, "#doubled", "4")),
    Effect.andThen(Effect.promise(() => page.locator("#doubled").allTextContents())),
  );

const browserClicks = (
  url: URL,
): Effect.Effect<Readonly<{ todos: readonly string[]; doubled: readonly string[] }>> =>
  Effect.gen(function* clicks() {
    const browser = yield* withBrowser;
    const page = yield* opened(browser, url);
    const todos = yield* clicked(page);
    const doubled = yield* bumpedTwice(page);
    return { todos, doubled };
  }).pipe(Effect.scoped);

const browserRefresh = (url: URL): Effect.Effect<Readonly<{ before: number; after: number }>> =>
  Effect.gen(function* refresh() {
    const browser = yield* withBrowser;
    const page = yield* Effect.promise(() => browser.newPage());
    const listCalls = yield* listCallsOf(page);
    yield* Effect.promise(() => page.goto(url.href, { waitUntil: "networkidle" }));
    yield* Effect.sleep(SETTLE_MILLISECONDS);
    const before = listCalls();
    yield* Effect.promise(() => page.click("#refresh"));
    yield* Effect.sleep(SETTLE_MILLISECONDS);
    return { before, after: listCalls() };
  }).pipe(Effect.scoped);

const policyViolations = (): readonly string[] => [...violations];

/** @hime5 plover-todo.todos.test.hidden */
const HIDDEN = `
Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true });
document.dispatchEvent(new Event("visibilitychange"));
`;

const scriptsIn = (
  ...segments: readonly string[]
): Effect.Effect<string, PlatformError.PlatformError, FileSystem.FileSystem | Path.Path> =>
  Effect.gen(function* joined() {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const directory = path.join(appRoot, "dist", ...segments);
    const files = yield* fs.readDirectory(directory, { recursive: true });
    const read = (file: string): Effect.Effect<string, PlatformError.PlatformError> =>
      fs.readFileString(path.join(directory, file));
    const scripts = pipe(files, Arr.filter(Str.endsWith(".js")));
    const code = yield* Effect.forEach(scripts, read, { concurrency: 1 });
    return pipe(code, Arr.join("\n"));
  });

/** @hime5 plover-todo.todos.test.client-code */
const clientCode = scriptsIn("client", "assets");

/** @hime5 plover-todo.todos.test.worker-code */
const workerCode = scriptsIn("ssr");

/** @hime5 plover-todo.todos.test.server-code-in */
const serverCodeIn = Effect.gen(function* bundles() {
  const client = yield* clientCode;
  const worker = yield* workerCode;
  return {
    client: pipe(client, Str.includes(TodoStore.key)),
    worker: pipe(worker, Str.includes(TodoStore.key)),
  };
});

type Answer = Awaited<ReturnType<Miniflare["dispatchFetch"]>>;

const fetched = (miniflare: Miniflare, url: URL): Effect.Effect<Answer> =>
  Effect.promise(() => miniflare.dispatchFetch(url));

const textOf = (answer: Answer): Effect.Effect<string> => Effect.promise(() => answer.text());

/** @hime5 plover-todo.todos.test.prerendered-file */
const prerenderedFile = Effect.gen(function* prerendered() {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  return yield* fs.exists(path.join(appRoot, "dist", "client", "about.html"));
});

/** @hime5 plover-todo.todos.test.prerendered */
const PRERENDERED = "plover-todo prerendered at build time";

/** @hime5 plover-todo.todos.test.rendered */
const RENDERED = '<ul id="todos"><li><span translate="no">first</span>';

const workerAnswers = (
  miniflare: Miniflare,
): Effect.Effect<
  Readonly<{
    rendered: boolean;
    missing: number;
    missingPage: boolean;
    api: unknown;
    policy: string | null;
    prerendered: Readonly<{ file: boolean; served: boolean; policy: string | null }>;
  }>,
  PlatformError.PlatformError,
  FileSystem.FileSystem | Path.Path
> =>
  Effect.gen(function* answers() {
    const url = yield* Effect.promise(() => miniflare.ready);
    const answer = yield* fetched(miniflare, url);
    const page = yield* textOf(answer);
    const missing = yield* fetched(miniflare, new URL("/nope", url));
    const missingPage = yield* textOf(missing);
    const api = yield* fetched(miniflare, new URL("/api/todos", url)).pipe(
      Effect.flatMap((response) => Effect.promise(() => response.json())),
    );
    const about = yield* fetched(miniflare, new URL("/about", url));
    const aboutPage = yield* textOf(about);
    const file = yield* prerenderedFile;
    return {
      prerendered: {
        file,
        served: pipe(aboutPage, Str.includes(PRERENDERED)),
        policy: about.headers.get("content-security-policy"),
      },
      rendered: pipe(page, Str.includes(RENDERED)),
      missing: missing.status,
      missingPage: pipe(missingPage, Str.includes('id="missing">Not found</h1>')),
      api,
      policy: answer.headers.get("content-security-policy"),
    };
  });

/** @hime5 plover-todo.todos.test.not-found */
const NOT_FOUND = 404;

/** @hime5 plover-todo.todos.test.no-content */
const NO_CONTENT = 204;

/** @hime5 plover-todo.todos.test.page-policy */
const PAGE_POLICY = `${
  serverPageHeaders({
    report: "/_reports",
    style: ["'sha256-03H/EKQ3LJuQsQVJzaVxXiTovqZXv4fPdrGh2+TOZOc='"],
  })["Content-Security-Policy"]
}; require-trusted-types-for 'script'; trusted-types default`;

/** @hime5 plover-todo.todos.test.browser-export-seconds */
const BROWSER_EXPORT_SECONDS = 20;

/** @hime5 plover-todo.todos.test.browser-export */
const BROWSER_EXPORT = Duration.seconds(BROWSER_EXPORT_SECONDS);

/** @hime5 plover-todo.todos.test.trace-context */
const TRACE_CONTEXT = "http.request.header.traceparent";

/** @hime5 plover-todo.todos.test.wait-error */
type WaitError = Effect.Error<ReturnType<typeof waitForSpans>> | Cause.NoSuchElementError;

const workerLog = (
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
  workerLog("otlp.span", (annotations) => annotations["spanName"] === name && where(annotations));

const browserEvent = (
  name: string,
  where: (annotations: Annotations) => boolean,
): Effect.Effect<Annotations, WaitError> =>
  workerLog("otlp.log", (annotations) => annotations["eventName"] === name && where(annotations));

const metric = (
  name: string,
  where: (annotations: Annotations) => boolean,
): Effect.Effect<Annotations, WaitError> =>
  workerLog(
    "otlp.metric",
    (annotations) => annotations["metricName"] === name && where(annotations),
  );

const clickedAndLeft = (url: URL): Effect.Effect<void, WaitError, Scope.Scope> =>
  Effect.gen(function* clickOnce() {
    const browser = yield* withBrowser;
    const page = yield* opened(browser, url);
    yield* clicked(page);
    yield* bumpedTwice(page);
    yield* Effect.promise(() => page.evaluate(HIDDEN));
    yield* browserEvent(
      "browser.page.visibility",
      hasAttribute("browser.page.visibility_state", "hidden"),
    );
    yield* Effect.promise(() => page.goto("about:blank"));
  });

/** @hime5 plover-todo.todos.test.app-metrics */
const appMetrics = Effect.gen(function* measuredByApp() {
  const added = yield* metric("todo.added", () => true);
  const command = yield* metric("plover.command", hasAttribute("plover.command", "AddTodo"));
  return { added, command };
});

const webVital = (name: string): Effect.Effect<Annotations, WaitError> =>
  browserEvent("browser.web_vital", hasAttribute("browser.web_vital.name", name));

const workerSpan = (
  where: (span: ReceivedSpan) => boolean,
): Effect.Effect<ReceivedSpan, WaitError> =>
  waitForSpans({ where }).pipe(Effect.flatMap((spans) => Effect.fromOption(Arr.head(spans))));

/** @hime5 plover-todo.todos.test.page-render */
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

/** @hime5 plover-todo.todos.test.rest-call */
const restCall = Effect.gen(function* call() {
  const handler = yield* workerSpan((span) => span.name === "AddTodo");
  const request = yield* workerSpan(
    (span) => span.name === "POST" && span.spanId === handler.parentSpanId,
  );
  return { request, handler };
});

/** @hime5 plover-todo.todos.test.browser-telemetry */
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

/** @hime5 plover-todo.todos.test.build-telemetry */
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
        prerendered: { file: false, served: true, policy: PAGE_POLICY },
      },
      browser: { todos: ["first", "second"], doubled: ["4"] },
      violations: [],
    });
  }).pipe(Effect.scoped, Effect.provide(nodeServices), Effect.runPromise));

test("the framework traces a page load and a click from the browser through the Worker without app code", () =>
  Effect.gen(function* traced() {
    yield* built.pipe(Effect.andThen(clearTelemetry));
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
      command: COMMAND,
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

test("a metric the app records in a command reaches Workers Logs next to plover's own command metric", () =>
  Effect.gen(function* appMeasured() {
    yield* built;
    const miniflare = yield* withTracedMiniflare;
    const url = yield* Effect.promise(() => miniflare.ready);
    yield* clickedAndLeft(url);
    const metrics = yield* appMetrics;

    expect(metrics).toMatchObject({
      added: { service: "plover-todo", kind: "sum", value: 1 },
      command: {
        service: "plover-todo",
        kind: "sum",
        attributes: { "plover.outcome": "succeeded" },
      },
    });
  }).pipe(Effect.scoped, Effect.provide(nodeServices), Effect.runPromise));

/** @hime5 plover-todo.todos.test.adds */
const ADDS = 2;

/** @hime5 plover-todo.todos.test.one-added */
const ONE_ADDED = 1;

/** @hime5 plover-todo.todos.test.none-added */
const NONE_ADDED = 0;

const addedOverRest = (miniflare: Miniflare, url: URL): Effect.Effect<void> =>
  Effect.promise(() =>
    miniflare.dispatchFetch(new URL("/_api/AddTodo", url), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: '{"title":"over rest"}',
    }),
  ).pipe(Effect.flatMap(textOf), Effect.asVoid);

const isAdded = (annotations: Annotations): boolean =>
  annotations["metricName"] === "todo.added" &&
  Predicate.isNumber(annotations["value"]) &&
  annotations["value"] > NONE_ADDED;

/** @hime5 plover-todo.todos.test.added-values */
const addedValues = waitForLogs({
  where: ({ body }) =>
    pipe(
      decodeLine(body),
      Option.exists((line) => line.message === "otlp.metric" && isAdded(line.annotations)),
    ),
  count: ADDS,
  timeout: BROWSER_EXPORT,
}).pipe(
  Effect.map(Arr.flatMap(({ body }) => Option.toArray(decodeLine(body)))),
  Effect.map(Arr.map(({ annotations }) => annotations["value"])),
);

test("each request sends only the metric updates it made itself", () =>
  Effect.gen(function* perRequest() {
    yield* built;
    const miniflare = yield* withTracedMiniflare;
    const url = yield* Effect.promise(() => miniflare.ready);
    yield* clearTelemetry;
    yield* addedOverRest(miniflare, url);
    yield* addedOverRest(miniflare, url);
    const values = yield* addedValues;

    expect(values).toStrictEqual(Arr.replicate(ONE_ADDED, ADDS));
  }).pipe(Effect.scoped, Effect.provide(nodeServices), Effect.runPromise));

/** @hime5 plover-todo.todos.test.audited */
const audited = Effect.gen(function* auditTrailOf() {
  const entry = yield* workerLog("plover.audit", () => true);
  const notice = yield* workerLog("plover.notice.held", () => true);
  return {
    command: entry["command"],
    outcome: entry["outcome"],
    args: entry["args"],
    traced: Predicate.isString(entry["traceId"]),
    notice,
  };
});

test("plover writes an audit log entry for each command without app code and holds notices outside production", () =>
  Effect.gen(function* auditTrail() {
    yield* built;
    const miniflare = yield* withTracedMiniflare;
    const url = yield* Effect.promise(() => miniflare.ready);
    yield* clearTelemetry;
    yield* addedOverRest(miniflare, url);
    const entry = yield* audited;

    expect(entry).toStrictEqual({
      command: "AddTodo",
      outcome: "succeeded",
      args: { title: "over rest" },
      traced: true,
      notice: { kind: "transactional", subject: "Todo added" },
    });
  }).pipe(Effect.scoped, Effect.provide(nodeServices), Effect.runPromise));

/** @hime5 plover-todo.todos.test.blocked */
const BLOCKED = "csp-violation";

const reported = (miniflare: Miniflare, url: URL, body: string): Effect.Effect<number> =>
  Effect.promise(() =>
    miniflare.dispatchFetch(new URL("/_reports", url), {
      method: "POST",
      headers: { "content-type": "application/reports+json" },
      body,
    }),
  ).pipe(Effect.map(({ status }) => status));

const violationOf = (directive: string): Effect.Effect<Annotations, WaitError> =>
  workerLog("browser.report", ({ type, body }) =>
    pipe(
      decodeAttributes(body),
      Option.exists((found) => type === BLOCKED && found["effectiveDirective"] === directive),
    ),
  );

test("every report of a browser is logged, both the list that Chrome sends and the single report that Safari sends", () =>
  Effect.gen(function* reportsKept() {
    yield* built;
    const miniflare = yield* withTracedMiniflare;
    const url = yield* Effect.promise(() => miniflare.ready);
    yield* clearTelemetry;
    const listed = yield* reported(
      miniflare,
      url,
      `[{"type":"${BLOCKED}","url":"${url.href}","body":{"effectiveDirective":"img-src"}}]`,
    );
    const alone = yield* reported(
      miniflare,
      url,
      `{"type":"${BLOCKED}","url":"${url.href}","body":{"effectiveDirective":"font-src"}}`,
    );
    const logged = yield* Effect.all([violationOf("img-src"), violationOf("font-src")], {
      concurrency: 1,
    });

    expect([listed, alone]).toStrictEqual([NO_CONTENT, NO_CONTENT]);
    expect(logged).toMatchObject([
      { url: url.href, body: { effectiveDirective: "img-src" } },
      { url: url.href, body: { effectiveDirective: "font-src" } },
    ]);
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

/** @hime5 plover-todo.todos.test.web-vitals-vitals */
const Vitals = Schema.Struct({ lcp: Schema.Finite, cls: Schema.Finite, inp: Schema.Finite });

/** @hime5 plover-todo.todos.test.web-vitals-recorder */
const RECORDER = `
globalThis.__vitals = { lcp: 0, cls: 0, inp: 0 };
new PerformanceObserver((list) => {
  for (const entry of list.getEntries()) globalThis.__vitals.lcp = entry.startTime;
}).observe({ type: "largest-contentful-paint", buffered: true });
new PerformanceObserver((list) => {
  for (const entry of list.getEntries()) if (!entry.hadRecentInput) globalThis.__vitals.cls += entry.value;
}).observe({ type: "layout-shift", buffered: true });
new PerformanceObserver((list) => {
  for (const entry of list.getEntries()) globalThis.__vitals.inp = Math.max(globalThis.__vitals.inp, entry.duration);
}).observe({ type: "event", buffered: true, durationThreshold: 16 });
`;

/** @hime5 plover-todo.todos.test.web-vitals-read */
const READ = "globalThis.__vitals";

const decodeVitals = Schema.decodeUnknownEffect(Vitals);

const measuredVitals = (url: URL): Effect.Effect<typeof Vitals.Type, Schema.SchemaError> =>
  Effect.gen(function* measure() {
    const browser = yield* withBrowser;
    const page = yield* Effect.promise(() => browser.newPage());
    yield* Effect.promise(() => page.addInitScript(RECORDER));
    yield* Effect.promise(() => page.goto(url.href, { waitUntil: "networkidle" }));
    yield* Effect.promise(() => page.click("#add"));
    yield* Effect.promise(() => page.locator("#todos li").filter({ hasText: "second" }).waitFor());
    const recorded = yield* Effect.promise((): Promise<unknown> => page.evaluate(READ));
    return yield* decodeVitals(recorded);
  }).pipe(Effect.scoped);

/** @hime5 plover-todo.todos.test.web-vitals-lcp-budget */
const LCP_BUDGET = 2500;

/** @hime5 plover-todo.todos.test.web-vitals-cls-budget */
const CLS_BUDGET = 0.1;

/** @hime5 plover-todo.todos.test.web-vitals-inp-budget */
const INP_BUDGET = 200;

/** @hime5 plover-todo.todos.test.web-vitals-nothing */
const NOTHING = 0;

test("a plover page loads and answers a click within the Web Vitals budget", () =>
  Effect.gen(function* vitals() {
    yield* built;
    const miniflare = yield* withMiniflare;
    const url = yield* Effect.promise(() => miniflare.ready);
    const { lcp, cls, inp } = yield* measuredVitals(url);

    expect({
      lcp: lcp > NOTHING && lcp <= LCP_BUDGET,
      cls: cls <= CLS_BUDGET,
      inp: inp <= INP_BUDGET,
    }).toStrictEqual({ lcp: true, cls: true, inp: true });
  }).pipe(Effect.scoped, Effect.provide(nodeServices), Effect.runPromise));

/** @hime5 plover-todo.todos.test.script-sinks */
const SCRIPT_SINKS = `(() => {
  const accepted = (write) => {
    try {
      write();
      return true;
    } catch {
      return false;
    }
  };
  return {
    worker: accepted(() => new Worker("/worker.js").terminate()),
    foreign: accepted(() => {
      document.createElement("script").src = "https://example.com/worker.js";
    }),
    html: accepted(() => {
      document.createElement("div").innerHTML = "<b>x</b>";
    }),
  };
})()`;

test("a page starts workers from its own origin but refuses scripts from elsewhere and HTML strings", () =>
  Effect.gen(function* sinks() {
    yield* built;
    const miniflare = yield* withMiniflare;
    const url = yield* Effect.promise(() => miniflare.ready);
    const browser = yield* withBrowser;
    const page = yield* Effect.promise(() => browser.newPage());
    yield* Effect.promise(() => page.goto(url.href, { waitUntil: "networkidle" }));
    const answered = yield* Effect.promise((): Promise<unknown> => page.evaluate(SCRIPT_SINKS));

    expect(answered).toStrictEqual({ worker: true, foreign: false, html: false });
  }).pipe(Effect.scoped, Effect.provide(nodeServices), Effect.runPromise));
