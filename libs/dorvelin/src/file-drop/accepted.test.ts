import { layer } from "@effect/vitest";
import { Array as Arr, ByteSize, Effect, Layer, pipe } from "effect";
import type { FileDropProps } from "effect/ui/kit";
import { expect } from "vite-plus/test";

import { checkedFiles } from "./accepted.ts";

/** @hime5 dorvelin.file-drop.test.files */
const FILES = [
  new File(["aa"], "a.png", { type: "image/png" }),
  new File(["bbbbbb"], "b.png", { type: "image/png" }),
  new File(["c"], "c.txt", { type: "text/plain" }),
  new File(["d"], "d.md", { type: "" }),
];

const namesOf = (files: readonly File[]): string =>
  pipe(
    files,
    Arr.map(({ name }) => name),
    Arr.join(" "),
  );

/** @hime5 dorvelin.file-drop.test.small */
const SMALL = { bytes: 3 };

/** @hime5 dorvelin.file-drop.test.row */
interface Row {
  readonly props: FileDropProps;
  readonly taken: string;
  readonly turned: string;
}

/** @hime5 dorvelin.file-drop.test.rows */
const ROWS: readonly Row[] = [
  { props: { multiple: true }, taken: "a.png b.png c.txt d.md", turned: "" },
  { props: { multiple: true, accept: ["image/*"] }, taken: "a.png b.png", turned: "invalid-type" },
  { props: { multiple: true, accept: [".MD"] }, taken: "d.md", turned: "invalid-type" },
  {
    props: { multiple: true, maxSize: ByteSize.bytes(SMALL.bytes) },
    taken: "a.png c.txt d.md",
    turned: "file-too-large",
  },
  { props: {}, taken: "", turned: "too-many-files" },
];

layer(Layer.empty)("checked files", (it) => {
  it.effect.each(ROWS)("takes '$taken' and turns away for '$turned'", ({ props, taken, turned }) =>
    Effect.sync(() => {
      const checked = checkedFiles(FILES, props);
      const reasons = pipe(
        checked.turned,
        Arr.map(({ reason }) => reason),
        Arr.join(" "),
      );

      expect([namesOf(checked.taken), reasons]).toStrictEqual([taken, turned]);
    }),
  );
});
