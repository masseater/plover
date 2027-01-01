import { connect } from "node:http2";
import { gzipSync } from "node:zlib";

import { create, toBinary } from "@bufbuild/protobuf";
import { Effect } from "effect";
import { expect, test } from "vite-plus/test";

import { ExportTraceServiceRequestSchema } from "#/otlp-proto/index.ts";

import { receiverAddress, waitForSpans } from "./vitest-otlp.ts";

/** @hime5 workers-otel.test.vitest-otlp-grpc.path */
const PATH = "/opentelemetry.proto.collector.trace.v1.TraceService/Export";

/** @hime5 workers-otel.test.vitest-otlp-grpc.trace-id */
const TRACE_ID = new TextEncoder().encode("sixteen-byte-id!");

/** @hime5 workers-otel.test.vitest-otlp-grpc.span-id */
const SPAN_ID = new TextEncoder().encode("8-byte-i");

/** @hime5 workers-otel.test.vitest-otlp-grpc.header-bytes */
const HEADER_BYTES = 5;

/** @hime5 workers-otel.test.vitest-otlp-grpc.flag-offset */
const FLAG_OFFSET = 0;

/** @hime5 workers-otel.test.vitest-otlp-grpc.length-offset */
const LENGTH_OFFSET = 1;

/** @hime5 workers-otel.test.vitest-otlp-grpc.encoding */
interface Encoding {
  readonly name: string;
  readonly flag: number;
  readonly headers: Readonly<Record<string, string>>;
  readonly encode: (bytes: Uint8Array) => Uint8Array;
}

/** @hime5 workers-otel.test.vitest-otlp-grpc.encodings */
const ENCODINGS: readonly Encoding[] = [
  { name: "plain", flag: 0, headers: {}, encode: (bytes: Uint8Array): Uint8Array => bytes },
  { name: "gzip", flag: 1, headers: { "grpc-encoding": "gzip" }, encode: gzipSync },
];

const framed = ({ flag, encode }: Encoding, message: Uint8Array): Uint8Array => {
  const body = encode(message);
  const bytes = new Uint8Array(HEADER_BYTES + body.length);
  const view = new DataView(bytes.buffer);
  view.setUint8(FLAG_OFFSET, flag);
  view.setUint32(LENGTH_OFFSET, body.length);
  bytes.set(body, HEADER_BYTES);
  return bytes;
};

const spanNamed = (name: string): Uint8Array =>
  toBinary(
    ExportTraceServiceRequestSchema,
    create(ExportTraceServiceRequestSchema, {
      resourceSpans: [{ scopeSpans: [{ spans: [{ name, traceId: TRACE_ID, spanId: SPAN_ID }] }] }],
    }),
  );

const exported = (origin: string, encoding: Encoding): Effect.Effect<unknown> =>
  Effect.callback((resume) => {
    const session = connect(origin);
    const call = session.request({
      ":method": "POST",
      ":path": PATH,
      "content-type": "application/grpc",
      te: "trailers",
      ...encoding.headers,
    });
    call.once("trailers", (trailers) => {
      session.close();
      resume(Effect.succeed(trailers["grpc-status"]));
    });
    call.resume();
    call.end(framed(encoding, spanNamed(encoding.name)));
  });

test("OTLP/gRPC reaches the receiver, plain and gzip-compressed", () =>
  Effect.gen(function* grpc() {
    const { grpcEndpoint } = yield* receiverAddress;
    const statuses = yield* Effect.forEach(
      ENCODINGS,
      (encoding) => exported(grpcEndpoint, encoding),
      { concurrency: 1 },
    );

    expect(statuses).toStrictEqual(["0", "0"]);

    const spans = yield* waitForSpans({ count: ENCODINGS.length });

    expect(spans).toMatchObject([{ name: "plain" }, { name: "gzip" }]);
  }).pipe(Effect.runPromise));
