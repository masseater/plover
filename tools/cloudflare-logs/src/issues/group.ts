import { contextOf, firstLine } from "@r_masseater/plover/sourcemaps";
import {
  Array as Arr,
  Hash,
  Number as Num,
  Option,
  Order,
  Record as Rec,
  Result,
  String as Str,
  pipe,
} from "effect";

import type { Analysed, TraceMap } from "./analyse.ts";
import type { Suppressed } from "./occurrences.ts";
import type { Traced } from "./trace.ts";

type Context = Option.Option.Value<ReturnType<typeof contextOf>>;

type Frame = Parameters<typeof contextOf>[1];

/** @hime5 cloudflare-logs.issues.group.most-messages */
const MOST_MESSAGES = 5;

/** @hime5 cloudflare-logs.issues.group.hex */
const HEX = 16;

/** @hime5 cloudflare-logs.issues.group.hash-range */
const HASH_RANGE = 4_294_967_296;

/** @hime5 cloudflare-logs.issues.group.node-modules */
const NODE_MODULES = "node_modules";

/** @hime5 cloudflare-logs.issues.group.separator */
const SEPARATOR = "\n";

/** @hime5 cloudflare-logs.issues.group.message-count */
export interface MessageCount {
  readonly message: string;
  readonly count: number;
}

/** @hime5 cloudflare-logs.issues.group.issue */
export interface Issue {
  readonly id: string;
  readonly scriptName: string;
  readonly type: string;
  readonly place: Analysed["place"];
  readonly count: number;
  readonly occurrences: number;
  readonly suppressed: number;
  readonly messages: readonly MessageCount[];
  readonly first: number;
  readonly last: number;
  readonly context: Option.Option<Context & { readonly file: string }>;
}

/** @hime5 cloudflare-logs.issues.group.probe */
export interface Probe {
  readonly scriptName: string;
  readonly type: string;
  readonly count: number;
  readonly frames: readonly Frame[];
}

/** @hime5 cloudflare-logs.issues.group.grouped */
export interface Grouped {
  readonly issues: readonly Issue[];
  readonly probes: readonly Probe[];
  readonly unmatchedSuppressed: number;
}

/** @hime5 cloudflare-logs.issues.group.by-count */
const BY_COUNT = Order.flip(
  Order.mapInput(Order.Number, ({ count }: { readonly count: number }) => count),
);

/** @internal */
export const issueIdOf = (key: string): string =>
  ((Hash.string(key) + HASH_RANGE) % HASH_RANGE).toString(HEX);

const suppressedKey = (scriptName: string, fingerprint: string): string =>
  `${scriptName}${SEPARATOR}${fingerprint}`;

const fingerprintsOf = (group: readonly Analysed[]): readonly string[] =>
  pipe(
    group,
    Arr.flatMap(({ occurrence }: Analysed) =>
      pipe(
        occurrence.fingerprint,
        Option.map((fingerprint) => suppressedKey(occurrence.scriptName, fingerprint)),
        Arr.fromOption,
      ),
    ),
    Arr.dedupe,
  );

const suppressedIn = (suppressed: readonly Suppressed[], keys: readonly string[]): number =>
  pipe(
    suppressed,
    Arr.filter((entry: Suppressed) =>
      Arr.contains(keys, suppressedKey(entry.scriptName, entry.fingerprint)),
    ),
    Arr.map(({ count }: Suppressed) => count),
    Num.sumAll,
  );

const messagesOf = (group: readonly Analysed[]): readonly MessageCount[] =>
  pipe(
    group,
    Arr.groupBy(({ occurrence }: Analysed) => firstLine(occurrence.message)),
    Rec.toEntries,
    Arr.map(([message, found]): MessageCount => ({ message, count: Arr.length(found) })),
    (counts) => Arr.sort(counts, BY_COUNT),
    Arr.take(MOST_MESSAGES),
  );

const contextIn = (
  maps: Readonly<Record<string, TraceMap>>,
  { traced, place }: Analysed,
): Issue["context"] => {
  const placeFile = place.pipe(Option.map(({ file }) => file));
  return pipe(
    traced,
    Arr.findFirst((entry: Traced) =>
      pipe(
        Option.all({ frame: Result.getSuccess(entry.original), mapId: entry.mapId }),
        Option.filter(({ frame }) => !Str.includes(NODE_MODULES)(frame.file)),
        Option.filter(({ frame }) => Option.getOrElse(placeFile, () => frame.file) === frame.file),
        Option.flatMap(({ frame, mapId }) =>
          pipe(
            Rec.get(maps, mapId),
            Option.flatMap((map) => contextOf(map, frame)),
            Option.map(({ from, lines }) => ({ from, lines, file: frame.file })),
          ),
        ),
      ),
    ),
  );
};

const issueOf =
  (maps: Readonly<Record<string, TraceMap>>, suppressed: readonly Suppressed[]) =>
  ([key, group]: readonly [string, Arr.NonEmptyReadonlyArray<Analysed>]): Issue => {
    const [head] = group;
    const times = pipe(
      group,
      Arr.map(({ occurrence }: Analysed) => occurrence.time),
    );
    const added = suppressedIn(suppressed, fingerprintsOf(group));
    return {
      id: issueIdOf(key),
      scriptName: head.occurrence.scriptName,
      type: head.occurrence.type,
      place: head.place,
      count: Arr.length(group) + added,
      occurrences: Arr.length(group),
      suppressed: added,
      messages: messagesOf(group),
      first: pipe(times, Arr.min(Order.Number)),
      last: pipe(times, Arr.max(Order.Number)),
      context: contextIn(maps, head),
    };
  };

const probeFrames = (traced: readonly Traced[]): readonly Frame[] =>
  pipe(
    traced,
    Arr.flatMap((entry: Traced) => entry.original.pipe(Result.getSuccess, Arr.fromOption)),
  );

const probeOf = ([, group]: readonly [string, Arr.NonEmptyReadonlyArray<Analysed>]): Probe => {
  const [head] = group;
  return {
    scriptName: head.occurrence.scriptName,
    type: head.occurrence.type,
    count: Arr.length(group),
    frames: probeFrames(head.traced),
  };
};

/** @internal */
export const groupAll = (
  maps: Readonly<Record<string, TraceMap>>,
  analysed: readonly Analysed[],
  suppressed: readonly Suppressed[],
): Grouped => {
  const issues = pipe(
    analysed,
    Arr.filter(({ probe }: Analysed) => !probe),
    Arr.groupBy(({ key }: Analysed) => key),
    Rec.toEntries,
    Arr.map(issueOf(maps, suppressed)),
  );
  const probes = pipe(
    analysed,
    Arr.filter(({ probe }: Analysed) => probe),
    Arr.groupBy(({ key }: Analysed) => key),
    Rec.toEntries,
    Arr.map(probeOf),
  );
  const taken = fingerprintsOf(analysed);
  return {
    issues: Arr.sort(issues, BY_COUNT),
    probes: Arr.sort(probes, BY_COUNT),
    unmatchedSuppressed: pipe(
      suppressed,
      Arr.filter(
        (entry: Suppressed) =>
          !Arr.contains(taken, suppressedKey(entry.scriptName, entry.fingerprint)),
      ),
      Arr.map(({ count }: Suppressed) => count),
      Num.sumAll,
    ),
  };
};
