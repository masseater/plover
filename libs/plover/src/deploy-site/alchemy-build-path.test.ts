import { fileURLToPath } from "node:url";

import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import {
  Array as Arr,
  Effect,
  FileSystem,
  Option,
  Path,
  Predicate,
  Record as Rec,
  Schema,
  String as Str,
  pipe,
} from "effect";
import type { PlatformError } from "effect";
import { parse } from "vite-plus";
import { expect, test } from "vite-plus/test";

/** @hime5 plover.alchemy-build-path-test.package */
const PACKAGE = import.meta.resolve("@alchemy.run/cloudflare");

/** @hime5 plover.alchemy-build-path-test.provider */
const PROVIDER = ["..", "src", "Workers", "WorkerProvider.ts"];

/** @hime5 plover.alchemy-build-path-test.span */
const Span = Schema.Struct({ start: Schema.Finite, end: Schema.Finite });

/** @hime5 plover.alchemy-build-path-test.property */
const Property = Schema.Struct({
  type: Schema.Literal("Property"),
  key: Schema.Struct({ name: Schema.String }),
  value: Span,
});

/** @hime5 plover.alchemy-build-path-test.context-argument */
const ContextArgument = Schema.Struct({ properties: Schema.Array(Schema.Unknown) });

/** @hime5 plover.alchemy-build-path-test.decode-property */
const decodeProperty = Schema.decodeUnknownOption(Property);

/** @hime5 plover.alchemy-build-path-test.context-call */
const ContextCall = Schema.Struct({
  type: Schema.Literal("CallExpression"),
  callee: Schema.Struct({
    type: Schema.Literal("Identifier"),
    name: Schema.Literal("makeSourceContext"),
  }),
  arguments: Schema.Tuple([ContextArgument]),
});

/** @hime5 plover.alchemy-build-path-test.decode-call */
const decodeCall = Schema.decodeUnknownOption(ContextCall);

const callsIn = (node: unknown): readonly (typeof ContextCall.Type)[] => {
  if (Arr.isArray(node)) {
    return Arr.flatMap(callsIn)(node);
  }
  if (!Predicate.isObject(node)) {
    return [];
  }
  const children = Arr.flatMap(callsIn)(Rec.values({ ...node }));
  return Option.match(decodeCall(node), {
    onNone: () => children,
    onSome: (call) => [call, ...children],
  });
};

/** @hime5 plover.alchemy-build-path-test.white-space */
const WHITE_SPACE = /\s+/gu;

const compact = (text: string): string =>
  pipe(text, Str.replaceAll(WHITE_SPACE, ""), Str.replaceAll(",}", "}"));

const argumentIn = (
  file: string,
): Effect.Effect<
  readonly (readonly string[])[],
  PlatformError.PlatformError,
  FileSystem.FileSystem
> =>
  Effect.gen(function* read() {
    const fs = yield* FileSystem.FileSystem;
    const code = yield* fs.readFileString(file);
    const parsed = yield* Effect.promise(() => parse(file, code));
    const textOf = ({ key, value }: typeof Property.Type): readonly string[] => [
      key.name,
      compact(Str.slice(value.start, value.end)(code)),
    ];
    return pipe(
      Arr.head(callsIn(parsed.program)),
      Option.map(({ arguments: [argument] }) =>
        pipe(
          argument.properties,
          Arr.map((property) => decodeProperty(property)),
          Arr.getSomes,
          Arr.map(textOf),
        ),
      ),
      Option.getOrElse((): readonly (readonly string[])[] => []),
    );
  });

/** @hime5 plover.alchemy-build-path-test.alchemy-file */
const alchemyFile = Effect.gen(function* alchemy() {
  const path = yield* Path.Path;
  const entry = yield* path.fromFileUrl(new URL(PACKAGE));
  return path.join(path.dirname(entry), ...PROVIDER);
});

/** @hime5 plover.alchemy-build-path-test.name */
const NAME = 1;

const nameOf = (property: readonly string[]): readonly string[] => Arr.take(property, NAME);

const namesOf = (properties: readonly (readonly string[])[]): readonly string[] =>
  pipe(properties, Arr.flatMap(nameOf));

test("Alchemy makes the build context of a Worker with the arguments plover copies", () =>
  Effect.gen(function* copied() {
    const provider = yield* alchemyFile;
    const alchemy = yield* argumentIn(provider);
    const copy = yield* argumentIn(fileURLToPath(new URL("./rebuilt.ts", import.meta.url)));

    expect(alchemy).toStrictEqual([
      ["dotAlchemy", "dotAlchemy"],
      ["id", "id"],
      ["fqn", "fqn"],
      ["workerName", "workerName"],
      ["props", "{...props,env:{...props.env,...(yield*resolveBuildEnv(props.env,opts.selfUrl))}}"],
      ["compatibility", "getCompatibility(props)"],
      ["stack", "{name:stack.name,stage:stack.stage}"],
      ["selfUrl", "opts.selfUrl"],
    ]);
    expect([...namesOf(copy), "selfUrl"]).toStrictEqual(namesOf(alchemy));
  }).pipe(Effect.provide(nodeServices), Effect.runPromise));
