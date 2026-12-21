import { text } from "node:stream/consumers";

import { withSqliteStore } from "@r_masseater/node-repo/sqlite-store";
import {
  logsPath,
  metricsPath,
  reportsPath,
  tracesPath,
} from "@r_masseater/plover-model/config/index.ts";
import type { Path as UrlPath } from "@r_masseater/plover-model/config/index.ts";
import { Array as Arr, Effect, FileSystem, Option, Path, Schema, pipe } from "effect";
import type { PlatformError } from "effect";
import { SqlClient } from "effect/sql";
import type { SqlError } from "effect/sql";
import type { Connect } from "vite-plus";

import { runForked } from "./load-sources.ts";

/** @hime5 plover.dev-telemetry.directory */
const DIRECTORY = ".plover";

/** @hime5 plover.dev-telemetry.telemetry */
const TELEMETRY = "telemetry.db";

/** @hime5 plover.dev-telemetry.ignore-all */
const IGNORE_ALL = "*\n";

/** @hime5 plover.dev-telemetry.ok */
const OK = 200;

/** @hime5 plover.dev-telemetry.bad-request */
const BAD_REQUEST = 400;

/** @hime5 plover.dev-telemetry.json */
const Json = Schema.fromJsonString(Schema.Unknown);

const decodeJson = Schema.decodeUnknownEffect(Json);

const encodeJson = Schema.encodeEffect(Json);

/** @hime5 plover.dev-telemetry.request */
type Request = Connect.IncomingMessage;

/** @hime5 plover.dev-telemetry.response */
type Response = Connect.NextHandleFunction extends (
  request: never,
  response: infer Answer,
  next: never,
) => unknown
  ? Answer
  : never;

/** @hime5 plover.dev-telemetry.exchange */
interface Exchange {
  readonly request: Request;
  readonly response: Response;
}

/**
 * @hime5 plover.dev-telemetry.signal
 * @internal
 */
export interface Signal {
  readonly name: string;
  readonly path: UrlPath;
}

const signalsOf = (base: UrlPath): readonly Signal[] => [
  { name: "traces", path: tracesPath(base) },
  { name: "logs", path: logsPath(base) },
  { name: "metrics", path: metricsPath(base) },
  { name: "reports", path: reportsPath(base) },
];

/**
 * @hime5 plover.dev-telemetry.sent
 * @internal
 */
export interface Sent {
  readonly method?: string | undefined;
  readonly url?: string | undefined;
}

/** @internal */
export const signalOf = (base: UrlPath, request: Sent): Option.Option<Signal> =>
  pipe(
    Option.liftPredicate(request, ({ method }) => method === "POST"),
    Option.flatMap(({ url }) => Option.fromNullishOr(url)),
    Option.map((url) => new URL(url, "http://localhost").pathname),
    Option.flatMap((pathname) =>
      pipe(
        signalsOf(base),
        Arr.findFirst(({ path }) => path === pathname),
      ),
    ),
  );

/** @internal */
export const appended = (
  root: string,
  signal: Signal,
  body: string,
): Effect.Effect<
  void,
  PlatformError.PlatformError | Schema.SchemaError | SqlError.SqlError,
  FileSystem.FileSystem | Path.Path
> =>
  Effect.gen(function* append() {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const directory = path.join(root, DIRECTORY);
    yield* fs.makeDirectory(directory, { recursive: true });
    yield* fs.writeFileString(path.join(directory, ".gitignore"), IGNORE_ALL);
    const line = yield* decodeJson(body).pipe(Effect.flatMap(encodeJson));
    const inserted = Effect.gen(function* insert() {
      const sql = yield* SqlClient.SqlClient;
      yield* sql`CREATE TABLE IF NOT EXISTS telemetry (signal TEXT NOT NULL, body TEXT NOT NULL)`;
      yield* sql`INSERT INTO telemetry ${sql.insert({ signal: signal.name, body: line })}`;
    });
    yield* inserted.pipe(withSqliteStore({ file: path.join(directory, TELEMETRY) }));
  });

const answered = (response: Response, status: number): void => {
  response.statusCode = status;
  response.setHeader("content-type", "application/json");
  response.end("{}");
};

const kept = (
  root: string,
  signal: Signal,
  { request, response }: Exchange,
): Effect.Effect<void, never, FileSystem.FileSystem | Path.Path> =>
  Effect.promise(() => text(request)).pipe(
    Effect.flatMap((body) => appended(root, signal, body)),
    Effect.match({
      onFailure: () => {
        answered(response, BAD_REQUEST);
      },
      onSuccess: () => {
        answered(response, OK);
      },
    }),
  );

/** @internal */
export const devTelemetry =
  (root: string, base: UrlPath): Connect.NextHandleFunction =>
  (request, response, next): void => {
    Option.match(signalOf(base, request), {
      onNone: () => {
        next();
      },
      onSome: (signal) => {
        runForked(kept(root, signal, { request, response }));
      },
    });
  };
