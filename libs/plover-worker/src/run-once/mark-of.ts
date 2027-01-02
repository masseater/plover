import { sha256Of } from "@r_masseater/quinvaro";
import { Array as Arr, Effect, pipe } from "effect";
import { randomHexUnsafe } from "effect/crypto/SecureRandom";

import type { Mark } from "./marks.ts";

/** @hime5 plover.run-marks.holder-bytes */
const HOLDER_BYTES = 16;

/** @internal */
export const markOf = (kind: string, parts: readonly string[]): Effect.Effect<Mark> =>
  sha256Of(
    pipe(
      parts,
      Arr.map((part) => `${part.length} ${part}`),
      Arr.join(" "),
    ),
  ).pipe(
    Effect.map((digest) => ({ name: `${kind} ${digest}`, holder: randomHexUnsafe(HOLDER_BYTES) })),
  );
