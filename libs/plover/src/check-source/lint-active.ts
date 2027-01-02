import { PACKAGE_JSON_FILE } from "@r_masseater/glossary";
import {
  Array as Arr,
  Effect,
  Number as Num,
  Option,
  Order,
  Path,
  Schema,
  String as Str,
  pipe,
} from "effect";

import { BuildError } from "#/build-error/index.ts";

import { manifestOf } from "./package-manifest.ts";

/** @hime5 plover.lint-active.policy */
const POLICY = "@r_masseater/msch";

/** @hime5 plover.lint-active.first-version */
const FIRST_VERSION = "0.227.0";

const decodeVersion = Schema.decodeUnknownOption(Schema.Struct({ version: Schema.String }));

const partsOf = (version: string): readonly number[] =>
  pipe(version, Str.split("."), Arr.map(Num.parse), Arr.getSomes);

const isSince = Order.isGreaterThanOrEqualTo(Order.Array(Num.Order));

const turnsLintOn = (version: string): boolean => isSince(partsOf(version), partsOf(FIRST_VERSION));

/** @internal */
export const lintChecked = Effect.fnUntraced(function* lintChecked(
  root: string,
): Effect.fn.Return<void, BuildError, Path.Path> {
  const path = yield* Path.Path;
  const installed = pipe(
    manifestOf(path.join(root, PACKAGE_JSON_FILE), POLICY),
    Option.flatMap(({ manifest }) => decodeVersion(manifest)),
  );
  if (!Option.exists(installed, ({ version }) => turnsLintOn(version))) {
    return yield* BuildError.make({
      message: `The lint rules of plover are off in this repository, so its mistakes show up one build at a time. Install ${POLICY} ${FIRST_VERSION} or later at the root of the repository and build the root vite.config.ts with its defineConfig, which turns the rules on.`,
    });
  }
  return yield* Effect.void;
});
