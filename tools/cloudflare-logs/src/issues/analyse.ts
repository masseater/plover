import { sourceContentFor } from "@jridgewell/trace-mapping";
import { PROBE_SOURCES, firstLine } from "@masseater.dev/plover/sourcemaps";
import type { Frame, traceMapOf } from "@masseater.dev/plover/sourcemaps";
import { Array as Arr, Effect, Option, Record as Rec, Result, String as Str, pipe } from "effect";

import type { Occurrence } from "./occurrences.ts";
import { programOf, statementLine } from "./statement.ts";
import type { AstNode } from "./statement.ts";
import type { Traced } from "./trace.ts";

/** @hime5 cloudflare-logs.issues.analyse.plover-types */
const PLOVER_TYPES: readonly string[] = [
  "PloverServerDefect",
  "PloverServerDenied",
  "PloverServerRejected",
  "PloverTransportFailure",
];

/** @hime5 cloudflare-logs.issues.analyse.outside-app */
const OUTSIDE_APP: readonly string[] = ["libs/plover/", "libs/effect-ui/", "node_modules"];

/** @hime5 cloudflare-logs.issues.analyse.separator */
const SEPARATOR = "\n";

export type TraceMap = ReturnType<typeof traceMapOf>;

/** @hime5 cloudflare-logs.issues.analyse.app-frame */
interface AppFrame {
  readonly frame: Frame;
  readonly mapId: string;
}

/** @hime5 cloudflare-logs.issues.analyse.analysed */
export interface Analysed {
  readonly occurrence: Occurrence;
  readonly traced: readonly Traced[];
  readonly probe: boolean;
  readonly key: string;
  readonly place: Option.Option<{
    readonly file: string;
    readonly line: number;
    readonly unresolved: Option.Option<"no-source">;
  }>;
}

const tracedFrames = (traced: readonly Traced[]): readonly AppFrame[] =>
  pipe(
    traced,
    Arr.flatMap((entry: Traced) =>
      Arr.fromOption(
        Option.all({
          frame: Result.getSuccess(entry.original),
          mapId: entry.mapId,
        }),
      ),
    ),
  );

const isProbe = (traced: readonly Traced[]): boolean =>
  pipe(
    tracedFrames(traced),
    Arr.some(({ frame }: AppFrame) =>
      pipe(
        PROBE_SOURCES,
        Arr.some((source: string) => Str.endsWith(source)(frame.file)),
      ),
    ),
  );

const appFrameOf = (traced: readonly Traced[]): Option.Option<AppFrame> =>
  pipe(
    tracedFrames(traced),
    Arr.findFirst(
      ({ frame }: AppFrame) =>
        !pipe(
          OUTSIDE_APP,
          Arr.some((part: string) => Str.includes(part)(frame.file)),
        ),
    ),
  );

const programId = (app: AppFrame): string => `${app.mapId}${SEPARATOR}${app.frame.file}`;

/** @hime5 cloudflare-logs.issues.analyse.parse-concurrency */
const PARSE_CONCURRENCY = 4;

/** @hime5 cloudflare-logs.issues.analyse.programs */
export type Programs = Readonly<Record<string, readonly [AstNode, string]>>;

const parsedOf =
  (maps: Readonly<Record<string, TraceMap>>) =>
  (app: AppFrame): Effect.Effect<Option.Option<readonly [string, readonly [AstNode, string]]>> => {
    const source = pipe(
      Rec.get(maps, app.mapId),
      Option.flatMap((map) => Option.fromNullishOr(sourceContentFor(map, app.frame.file))),
    );
    return Option.match(source, {
      onNone: () => Effect.succeedNone,
      onSome: (text) =>
        Effect.map(programOf(app.frame.file, text), (program) =>
          program.pipe(Option.map((found) => [programId(app), [found, text] as const] as const)),
        ),
    });
  };

/** @internal */
export const readPrograms = Effect.fn("cloudflare-logs.issues.read-programs")(
  function* readPrograms(
    maps: Readonly<Record<string, TraceMap>>,
    traced: readonly (readonly Traced[])[],
  ) {
    const apps = pipe(
      traced,
      Arr.flatMap((frames: readonly Traced[]) => Arr.fromOption(appFrameOf(frames))),
      Arr.dedupeWith((left, right) => programId(left) === programId(right)),
    );
    const parsed = yield* pipe(
      apps,
      Effect.forEach(parsedOf(maps), { concurrency: PARSE_CONCURRENCY }),
    );
    return Rec.fromEntries(Arr.getSomes(parsed)) satisfies Programs;
  },
);

const placeOf = (programs: Programs, app: AppFrame): Analysed["place"] => {
  const id = programId(app);
  return Option.some(
    pipe(
      Rec.get(programs, id),
      Option.flatMap(([program, text]) => statementLine(program, text, app.frame)),
      Option.match({
        onNone: () => ({
          file: app.frame.file,
          line: app.frame.line,
          unresolved: Option.some("no-source" as const),
        }),
        onSome: (line) => ({ file: app.frame.file, line, unresolved: Option.none() }),
      }),
    ),
  );
};

/** @internal */
export const analyse = (
  programs: Programs,
  occurrence: Occurrence,
  traced: readonly Traced[],
): Analysed => {
  const byMessage = Arr.join(
    [occurrence.scriptName, occurrence.type, firstLine(occurrence.message)],
    SEPARATOR,
  );
  const app = Option.filter(appFrameOf(traced), () => !Arr.contains(PLOVER_TYPES, occurrence.type));
  const place = app.pipe(Option.flatMap((found) => placeOf(programs, found)));
  const key = Option.match(place, {
    onNone: () => byMessage,
    onSome: ({ file, line }) =>
      Arr.join([occurrence.scriptName, occurrence.type, file, String(line)], SEPARATOR),
  });
  return { occurrence, traced, probe: isProbe(traced), key, place };
};
