import { Array as Arr, Effect, Exit, Option, Record as Rec, Schema, pipe } from "effect";
import { HttpTraceContext } from "effect/http";
import type { Span } from "effect/Tracer";

import { nanosOf } from "#/browser-telemetry/log-record.ts";
import type { Attributes } from "#/browser-telemetry/log-record.ts";
import { attributed, startSpan } from "#/browser-telemetry/start-span.ts";

import type { Instrument, Instrumented } from "./instrument.ts";
import { rayOfResponse } from "./ray-id.ts";

/** @hime5 plover.fetch-calls.methods */
const METHODS = [
  "CONNECT",
  "DELETE",
  "GET",
  "HEAD",
  "OPTIONS",
  "PATCH",
  "POST",
  "PUT",
  "QUERY",
  "TRACE",
];

/** @hime5 plover.fetch-calls.ports */
const PORTS: Readonly<Record<string, number>> = { "http:": 80, "https:": 443 };

/** @hime5 plover.fetch-calls.first-failed-status */
const FIRST_FAILED_STATUS = 400;

const taggedError = Schema.TaggedError;

class FetchFailed extends taggedError<FetchFailed, { readonly brand: unique symbol }>()(
  "FetchFailed",
  { message: Schema.String },
) {}

/** @hime5 plover.fetch-calls.outcome */
type Outcome = Readonly<{ exit: Exit.Exit<void, FetchFailed>; attributes: Attributes }>;

/** @hime5 plover.fetch-calls.named-method */
type NamedMethod = Readonly<{ span: string; attributes: Attributes }>;

const namedMethod = (method: string): NamedMethod => {
  if (pipe(METHODS, Arr.contains(method))) {
    return { span: method, attributes: { "http.request.method": method } };
  }
  return {
    span: "HTTP",
    attributes: { "http.request.method": "_OTHER", "http.request.method_original": method },
  };
};

const portOf = ({ port, protocol }: URL): Option.Option<number> => {
  if (port === "") {
    return Rec.get(PORTS, protocol);
  }
  return Option.some(Number(port));
};

const addressOf = (url: URL): Readonly<Record<string, string | number | undefined>> => ({
  "url.full": url.href,
  "server.address": url.hostname,
  "server.port": Option.getOrUndefined(portOf(url)),
});

const failed = (type: string, attributes: Attributes): Outcome => ({
  exit: Exit.fail(FetchFailed.make({ message: type })),
  attributes: { ...attributes, "error.type": type },
});

const answeredBy = (response: Response): Outcome => {
  const { status } = response;
  const attributes = { "http.response.status_code": status, ...rayOfResponse(response) };
  if (status >= FIRST_FAILED_STATUS) {
    return failed(String(status), attributes);
  }
  return { exit: Exit.void, attributes };
};

const broken = (cause: unknown): FetchFailed => {
  if (cause instanceof Error) {
    return FetchFailed.make({ message: cause.name });
  }
  return FetchFailed.make({ message: "Error" });
};

const brokenBy =
  (attributes: Attributes) =>
  ({ message }: FetchFailed): Outcome => {
    if (message === "AbortError") {
      return { exit: Exit.void, attributes };
    }
    return failed(message, attributes);
  };

const drained = (response: Response): Effect.Effect<Outcome> => {
  const outcome = answeredBy(response);
  return Option.match(Option.fromNullOr(response.clone().body), {
    onNone: () => Effect.succeed(outcome),
    onSome: (body) =>
      Effect.tryPromise({ try: () => body.pipeTo(new WritableStream()), catch: broken }).pipe(
        Effect.match({
          onFailure: brokenBy(outcome.attributes),
          onSuccess: () => outcome,
        }),
      ),
  });
};

const outcomeOf = (answer: Promise<Response>): Effect.Effect<Outcome> =>
  Effect.tryPromise({ try: () => answer, catch: broken }).pipe(
    Effect.matchEffect({
      onFailure: (failure) => Effect.sync(() => brokenBy({})(failure)),
      onSuccess: drained,
    }),
  );

const traced = (request: Request, span: Span, origin: string): Request => {
  if (new URL(request.url).origin !== origin) {
    return request;
  }
  const headers = new Headers(request.headers);
  const { b3, traceparent } = HttpTraceContext.toHeaders(span);
  for (const [name, value] of Rec.toEntries({ b3, traceparent })) {
    Option.map(Option.fromUndefinedOr(value), (text) => {
      headers.set(name, text);
    });
  }
  return new Request(request, { headers });
};

const urlOf = (input: RequestInfo | URL, { baseURI }: Document): string => {
  if (input instanceof Request) {
    return input.url;
  }
  return new URL(input, baseURI).href;
};

/** @hime5 plover.fetch-calls.call */
type Call = Readonly<{ answer: Promise<Response>; ended: Effect.Effect<void> }>;

const callOf = (page: Instrumented, request: Request): Call => {
  const { original } = page;
  const { performance, location } = page.view;
  const url = new URL(request.url);
  const method = namedMethod(request.method);
  const from = performance.now();
  const span = startSpan(page.tracer, {
    name: method.span,
    kind: "client",
    parent: page.activeSpan(),
    at: from,
    attributes: { ...method.attributes, ...addressOf(url) },
  });
  const answer = original(traced(request, span, location.origin));
  const ended = ({ attributes, exit }: Outcome): void => {
    const to = performance.now();
    attributed(span, attributes).end(nanosOf(to), exit);
    page.windows.add({ url: Option.some(url.href), from, to, span });
  };
  return { answer, ended: outcomeOf(answer).pipe(Effect.map(ended)) };
};

/** @internal */
export const fetchCalls: Instrument = (page) =>
  Effect.sync(() => {
    const { original, signal, view } = page;
    const patched: typeof original = (input, init) => {
      const url = urlOf(input, view.document);
      if (signal.aborted || page.isExport(url) || page.isTracedByEffect(url)) {
        return original(input, init);
      }
      const { answer, ended } = callOf(page, new Request(input, init));
      Effect.runFork(ended);
      return answer;
    };
    Object.assign(globalThis, { fetch: patched });
  });
