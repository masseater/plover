import { Array as Arr, Effect, Path, Record as Rec, Schema } from "effect";

import { literal } from "#/write-modules/index.ts";
import type { Code } from "#/write-modules/index.ts";

import type { KeptActs } from "./act-files.ts";

/** @hime5 plover.act-module.any-json */
const AnyJson = Schema.fromJsonString(Schema.Unknown);

const jsonOf = Schema.encodeEffect(AnyJson);

const importOf = (name: string, from: string): Code =>
  literal(from).pipe(Effect.map((source) => `import ${name} from ${source};`));

const propertyOf = (url: string, name: string): Code =>
  literal(url).pipe(Effect.map((key) => `${key}: ${name}`));

const actOf = ([name, act]: readonly [string, KeptActs["acts"][string]]): Code =>
  jsonOf(act).pipe(
    Effect.map((json) => `export const ${name} = { kind: "baked", images, ...${json} };`),
  );

const imageOf = (order: number): string => `image${order}`;

/** @internal */
export const actModule = (
  root: string,
  sheet: string,
  kept: KeptActs,
): Effect.Effect<string, Schema.SchemaError, Path.Path> =>
  Effect.gen(function* module() {
    const path = yield* Path.Path;
    const images = Rec.toEntries(kept.images);
    const imports = yield* Effect.forEach(
      images,
      ([, file], order) => importOf(imageOf(order), path.resolve(root, file)),
      { concurrency: 1 },
    );
    const properties = yield* Effect.forEach(
      images,
      ([url], order) => propertyOf(url, imageOf(order)),
      { concurrency: 1 },
    );
    const from = yield* literal(sheet);
    const exported = yield* Effect.forEach(Rec.toEntries(kept.acts), actOf, { concurrency: 1 });
    const imageNames = `const images = { ${Arr.join(properties, ", ")} };`;
    return Arr.join([`import ${from};`, ...imports, imageNames, ...exported], "\n");
  });
