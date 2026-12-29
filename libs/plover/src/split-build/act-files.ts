import type { Baked } from "@r_masseater/plover-act/studio/index.ts";
import {
  Array as Arr,
  Effect,
  FileSystem,
  Option,
  Path,
  Record as Rec,
  Schema,
  String as Str,
  pipe,
} from "effect";
import type { PlatformError } from "effect";

import { SOURCE } from "./app-files.ts";
import type { BuildError } from "./build-error.ts";
import { hashOf } from "./known-sheet.ts";
import { formatted, writeChanged } from "./types-file.ts";

/** @hime5 plover.act-files.format */
const FORMAT = "1";

/** @hime5 plover.act-files.directory */
const DIRECTORY = "src/generated/acts";

/** @hime5 plover.act-files.line */
const LINE = "\n";

/** @hime5 plover.act-files.sheet-name */
const SHEET_NAME = "act.css";

/** @hime5 plover.act-files.attributes */
const Attributes = Schema.Record(Schema.String, Schema.String);

/**
 * @hime5 plover.act-files.node
 * @internal
 */
export interface Node {
  readonly tag: string;
  readonly name?: string;
  readonly attrs?: typeof Attributes.Type;
  readonly text?: string;
  readonly children?: readonly Node[];
}

/** @hime5 plover.act-files.node-schema */
const NodeSchema: Schema.Codec<Node> = Schema.Struct({
  tag: Schema.String,
  name: Schema.optionalKey(Schema.String),
  attrs: Schema.optionalKey(Attributes),
  text: Schema.optionalKey(Schema.String),
  children: Schema.suspend(() => NodeSchema).pipe(Schema.Array, Schema.optionalKey),
});

/** @hime5 plover.act-files.act */
const Act = Schema.Struct({
  clock: Schema.Struct({
    kind: Schema.Literals(["scrolled", "timed"]),
    seconds: Schema.Finite,
  }),
  still: Schema.Finite,
  scores: Schema.Record(Schema.String, NodeSchema),
});

/** @hime5 plover.act-files.acts */
const Acts = Schema.Struct({
  digest: Schema.String,
  files: Schema.Array(Schema.String),
  images: Attributes,
  css: Schema.Array(Schema.String),
  acts: Schema.Record(Schema.String, Act),
});

/**
 * @internal
 */
export type KeptActs = typeof Acts.Type;

/** @hime5 plover.act-files.acts-line */
const ActsText = Schema.fromJsonString(Acts);

const decodeActs = Schema.decodeUnknownEffect(ActsText);

const encodeActs = Schema.encodeEffect(ActsText);

/** @internal */
export const placeOf =
  (root: string, file: string) =>
  (path: Path.Path): string => {
    const name = path.relative(path.join(root, SOURCE), file);
    const { dir, name: base } = path.parse(name);
    return path.join(root, DIRECTORY, dir, `${path.parse(base).name}.json`);
  };

/** @internal */
export const cssOf = ({ css }: Pick<KeptActs, "css">): string => Arr.join(css, LINE);

/** @hime5 plover.act-files.files */
type Files = FileSystem.FileSystem | Path.Path;

const digestOf = (
  root: string,
  files: readonly string[],
  sheet: string,
): Effect.Effect<string, PlatformError.PlatformError, Files> =>
  Effect.gen(function* digest() {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const read = (file: string): Effect.Effect<string, PlatformError.PlatformError> =>
      fs.readFile(path.resolve(root, file)).pipe(Effect.flatMap(hashOf));
    const hashes = yield* Effect.forEach(files, read, { concurrency: "unbounded" });
    const text = Arr.join([FORMAT, ...files, ...hashes, sheet], LINE);
    return yield* hashOf(new TextEncoder().encode(text));
  });

/** @internal */
export const keptActs = (
  root: string,
  place: string,
): Effect.Effect<Option.Option<KeptActs>, never, Files> =>
  Effect.gen(function* kept() {
    const fs = yield* FileSystem.FileSystem;
    const found = yield* fs.readFileString(place).pipe(Effect.flatMap(decodeActs));
    const digest = yield* digestOf(root, found.files, cssOf(found));
    return pipe(
      found,
      Option.liftPredicate(() => digest === found.digest),
    );
  }).pipe(Effect.orElseSucceed(Option.none));

/**
 * @hime5 plover.act-files.fresh
 * @internal
 */
export interface Fresh {
  readonly root: string;
  readonly place: string;
  readonly files: readonly string[];
  readonly images: ReadonlyMap<string, string>;
  readonly baked: readonly Baked[];
}

const sheetIn = (baked: readonly Baked[]): string =>
  pipe(
    baked,
    Arr.flatMap(({ css }) => css),
    Arr.join(LINE),
  );

const actsIn = (baked: readonly Baked[]): KeptActs["acts"] =>
  pipe(
    baked,
    Arr.map(({ name, act: { clock, still, scores } }) => [name, { clock, still, scores }] as const),
    Rec.fromEntries,
  );

const valuesIn = ({ attrs = {}, children = [] }: Node): readonly string[] => [
  ...Rec.values(attrs),
  ...pipe(children, Arr.flatMap(valuesIn)),
];

const shownIn = (acts: KeptActs["acts"]): ReadonlySet<string> =>
  new Set(
    pipe(
      Rec.values(acts),
      Arr.flatMap(({ scores }) => Rec.values(scores)),
      Arr.flatMap(valuesIn),
    ),
  );

const relativeImages = (
  { images, shown }: Readonly<{ images: Fresh["images"]; shown: ReadonlySet<string> }>,
  relative: (file: string) => string,
): KeptActs["images"] =>
  pipe(
    Arr.fromIterable(images),
    Arr.filter(([url]) => shown.has(url)),
    Arr.map(([url, file]) => [url, relative(file)] as const),
    Rec.fromEntries,
  );

/** @internal */
export const keepActs = ({
  root,
  place,
  files,
  images,
  baked,
}: Fresh): Effect.Effect<
  KeptActs,
  BuildError | PlatformError.PlatformError | Schema.SchemaError,
  Files
> =>
  Effect.gen(function* keep() {
    const path = yield* Path.Path;
    const relative = (file: string): string => path.relative(root, file);
    const sheet = yield* formatted(SHEET_NAME, sheetIn(baked));
    const own = Arr.sort(pipe(files, Arr.map(relative)), Str.Order);
    const digest = yield* digestOf(root, own, sheet);
    const acts = actsIn(baked);
    const kept = {
      digest,
      files: own,
      images: relativeImages({ images, shown: shownIn(acts) }, relative),
      css: Str.split(LINE)(sheet),
      acts,
    };
    const json = yield* encodeActs(kept);
    const text = yield* formatted(place, json);
    return yield* writeChanged(place, text).pipe(Effect.as(kept));
  });
