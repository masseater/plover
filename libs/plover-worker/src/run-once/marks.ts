import { Option, Schema } from "effect";
import type { Effect } from "effect";

const taggedError = Schema.TaggedError;

/** @internal */
export class MarksLost extends taggedError<MarksLost, { readonly brand: unique symbol }>()(
  "MarksLost",
  { cause: Schema.Defect() },
  { identifier: "MarksLost" },
) {}

/**
 * @hime5 plover.run-once.mark
 * @internal
 */
export interface Mark {
  readonly name: string;
  readonly holder: string;
}

/**
 * @hime5 plover.run-once.claimed
 * @internal
 */
export type Claimed =
  | Readonly<{ status: "mine" }>
  | Readonly<{ status: "running"; until: number }>
  | Readonly<{ status: "finished"; record: string }>;

/**
 * @hime5 plover.run-once.span
 * @internal
 */
export interface Span {
  readonly now: number;
  readonly until: number;
}

/**
 * @hime5 plover.run-once.marks
 * @internal
 */
export interface Marks {
  readonly claim: (mark: Mark, span: Span) => Effect.Effect<Claimed, MarksLost>;
  readonly finish: (mark: Mark, record: string, until: number) => Effect.Effect<void, MarksLost>;
  readonly release: (mark: Mark) => Effect.Effect<void, MarksLost>;
}

/**
 * @hime5 plover.run-once.held
 * @internal
 */
export interface Held {
  readonly holder: string;
  readonly record: Option.Option<string>;
  readonly until: number;
}

/** @internal */
export const claimedBy =
  ({ holder }: Mark) =>
  (held: Held): Claimed =>
    Option.match(held.record, {
      onSome: (record): Claimed => ({ status: "finished", record }),
      onNone: (): Claimed => {
        if (held.holder === holder) {
          return { status: "mine" };
        }
        return { status: "running", until: held.until };
      },
    });
