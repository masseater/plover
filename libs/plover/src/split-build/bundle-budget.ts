import { promisify } from "node:util";
import { gzip } from "node:zlib";

import { Array as Arr, Effect, Number as Num, Order, Record as Rec, pipe } from "effect";
import type { Plugin } from "vite-plus";

import { CLIENT } from "./build-app.ts";
import { checkReport } from "./build-error.ts";
import type { Check } from "./build-error.ts";

/** @hime5 plover.bundle-budget.check */
const BUDGET_CHECK: Check = {
  invariantId: "plover/bundle-budget",
  contract: "Each JavaScript chunk the browser loads stays within its gzip budget.",
  fix: "Load the heavy part with a dynamic import() so it leaves the first chunk, or remove what the page does not use.",
};

/** @hime5 plover.bundle-budget.kib */
const KIB = 1024;

/** @hime5 plover.bundle-budget.entry-kib */
const ENTRY_KIB = 450;

/** @hime5 plover.bundle-budget.chunk-kib */
const CHUNK_KIB = 400;

/** @hime5 plover.bundle-budget.named-modules */
const NAMED_MODULES = 5;

/**
 * @hime5 plover.bundle-budget.chunk
 * @internal
 */
export interface Chunk {
  readonly type: string;
  readonly fileName: string;
  readonly isEntry?: boolean;
  readonly code?: string;
  readonly modules?: Readonly<Record<string, Readonly<{ renderedLength: number }>>>;
}

/** @hime5 plover.bundle-budget.rendered */
type Rendered = readonly [string, Readonly<{ renderedLength: number }>];

/** @hime5 plover.bundle-budget.largest-first */
const LARGEST_FIRST = Order.flip(
  Order.mapInput(Num.Order, ([, rendered]: Rendered) => rendered.renderedLength),
);

const largestModules = (chunk: Chunk): string =>
  pipe(
    Arr.sort(Rec.toEntries(chunk.modules ?? {}), LARGEST_FIRST),
    Arr.take(NAMED_MODULES),
    Arr.map(
      ([id, { renderedLength }]) => `${id} (${Math.round(renderedLength / KIB).toString()} KiB)`,
    ),
    Arr.join(", "),
  );

/** @hime5 plover.bundle-budget.budget */
interface Budget {
  readonly kib: number;
  readonly of: string;
}

const budgetOf = (chunk: Chunk): Budget => {
  if (chunk.isEntry === true) {
    return { kib: ENTRY_KIB, of: "the first script of a page" };
  }
  return { kib: CHUNK_KIB, of: "a chunk loaded later" };
};

const gzipped = promisify(gzip);

const overBudget = (chunk: Chunk): Effect.Effect<readonly string[]> => {
  if (chunk.type !== "chunk") {
    return Effect.succeed([]);
  }
  const { kib, of } = budgetOf(chunk);
  return Effect.promise(() => gzipped(chunk.code ?? "")).pipe(
    Effect.map((packed) => Math.round(packed.byteLength / KIB)),
    Effect.map((size) =>
      Arr.filter(
        [
          `${chunk.fileName} is ${size.toString()} KiB gzipped, over the ${kib.toString()} KiB budget of ${of}. Split it with a lazy route or drop a dependency. Its largest modules: ${largestModules(chunk)}.`,
        ],
        () => size > kib,
      ),
    ),
  );
};

/** @internal */
export const budgetProblems = (
  bundle: Readonly<Record<string, Chunk>>,
): Effect.Effect<readonly string[]> =>
  Effect.all(Arr.map(Rec.values(bundle), overBudget), { concurrency: "unbounded" }).pipe(
    Effect.map(Arr.flatten),
  );

/** @internal */
export const bundleBudget = (): Plugin => ({
  name: "plover:bundle-budget",
  enforce: "post",
  applyToEnvironment: (environment) => environment.name === CLIENT,
  generateBundle(_options, bundle): Promise<void> {
    const failed = (problems: readonly string[]): void => {
      if (Arr.isReadonlyArrayNonEmpty(problems)) {
        this.error(checkReport(BUDGET_CHECK, "dist/client")(problems));
      }
    };
    return budgetProblems(bundle).pipe(Effect.map(failed), Effect.runPromise);
  },
});
