import { openedBrowser } from "@r_masseater/plover-act/open-browser";
import { bake } from "@r_masseater/plover-act/studio";
import type { Baked, Batch } from "@r_masseater/plover-act/studio";
import { sha256Of } from "@r_masseater/quinvaro";
import { Array as Arr, Effect, Option, Path, String as Str, pipe } from "effect";

import { BuildError } from "#/build-error/index.ts";
import { untranslatedIn } from "#/prerender-pages/index.ts";

import { keepActs, keptActs, placeOf, cssOf } from "./act-files.ts";
import { actModule } from "./act-module.ts";
import { actStock, themeText } from "./act-stock.ts";
import type { ActSource } from "./act-stock.ts";

/** @hime5 plover.act-shipped.mark-length */
const MARK_LENGTH = 4;

const bakedProblems = ({ name, problems }: Baked): readonly string[] =>
  pipe(
    problems,
    Arr.map(({ part, what }) => `${name}, ${part}: ${what}.`),
  );

const batchProblems = ({ baked, billings, strangers }: Batch): readonly string[] => [
  ...pipe(
    strangers,
    Arr.map((name) => `${name} is not an act. Export only act(...) from this file.`),
  ),
  ...pipe(
    billings,
    Arr.flatMap(({ name, pseudo }) => untranslatedIn(name, pseudo)),
  ),
  ...pipe(baked, Arr.flatMap(bakedProblems)),
];

/** @hime5 plover.act-shipped.themed-source */
interface ThemedSource extends ActSource {
  readonly theme: string;
}

const bakedAgain = Effect.fnUntraced(function* again(source: ThemedSource) {
  const { root, file, theme } = source;
  const path = yield* Path.Path;
  const { stock, files, sources } = yield* actStock(source);
  const browser = yield* openedBrowser;
  const hash = yield* sha256Of(path.relative(root, file));
  const batch = yield* bake({ browser, stock, mark: Str.takeLeft(MARK_LENGTH)(hash) });
  const problems = batchProblems(batch);
  if (Arr.isReadonlyArrayNonEmpty(problems)) {
    return yield* BuildError.make({
      message: `${path.relative(root, file)} [plover/acts]\n${Arr.join(problems, "\n")}`,
    });
  }
  return yield* keepActs({
    root,
    theme,
    place: placeOf(root, file)(path),
    files: files(),
    images: sources,
    baked: batch.baked,
  });
}, Effect.scoped);

/**
 * @hime5 plover.act-shipped.shipped
 * @internal
 */
export interface Shipped {
  readonly code: string;
  readonly css: string;
}

/** @internal */
export const shippedOf = Effect.fnUntraced(
  function* shipped(source: ActSource, sheet: string) {
    const { root, file, declared } = source;
    const path = yield* Path.Path;
    const theme = yield* themeText(declared);
    const kept = yield* keptActs({ root, theme }, placeOf(root, file)(path));
    const acts = yield* Option.match(kept, {
      onNone: () => bakedAgain({ ...source, theme }),
      onSome: (found) => Effect.succeed(found),
    });
    const code = yield* actModule(root, sheet, acts);
    return { code, css: cssOf(acts) };
  },
  Effect.mapError(({ message }) => message),
  Effect.result,
);
