import { layer } from "@effect/vitest";
import * as parts from "@r_masseater/dorvelin";
import * as behaviors from "@r_masseater/dorvelin/behaviors";
import { Array as Arr, Effect, Layer, Record as Rec, pipe } from "effect";
import { parse } from "vite-plus";
import { expect } from "vite-plus/test";

/** @hime5 dorvelin-gallery.drawn-exports.drawing-name */
const DRAWING_NAME = /^[A-Z]/u;

/** @hime5 dorvelin-gallery.drawn-exports.sources */
const SOURCES = import.meta.glob<string>("./gallery/**/*.ts", {
  query: "?raw",
  import: "default",
  eager: true,
});

const importedIn = (source: string): Effect.Effect<readonly string[]> =>
  pipe(
    Effect.promise(() => parse("scene.ts", source)),
    Effect.map(({ program }) =>
      pipe(
        program.body,
        Arr.flatMap((statement) => {
          if (statement.type !== "ImportDeclaration") {
            return [];
          }
          return statement.specifiers;
        }),
        Arr.flatMap((specifier) => {
          if (specifier.type !== "ImportSpecifier" || specifier.imported.type !== "Identifier") {
            return [];
          }
          return [specifier.imported.name];
        }),
      ),
    ),
  );

/** @hime5 dorvelin-gallery.drawn-exports.offered */
const OFFERED = pipe(
  [...Rec.keys(parts), ...Rec.keys(behaviors)],
  Arr.filter((name) => DRAWING_NAME.test(name)),
);

layer(Layer.empty)("the scenes", (it) => {
  it.effect("draw every part and behavior that dorvelin exports", () =>
    Effect.gen(function* draws() {
      const drawn = yield* Effect.forEach(Rec.values(SOURCES), importedIn, {
        concurrency: "unbounded",
      });

      const names = Arr.flatten(drawn);

      expect(pipe(OFFERED, Arr.difference(names))).toStrictEqual([]);
    }),
  );
});
