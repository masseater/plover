import { and, eq } from "drizzle-orm";
import type { SQL } from "drizzle-orm";
import type { EffectDrizzleQueryError } from "drizzle-orm/effect-core";
import { Array as Arr, Effect, Option, Schema } from "effect";

import { ploverFlowSteps } from "./plover.table.ts";
import type { Within } from "./subject.ts";

const taggedError = Schema.TaggedError;

/**
 * @stability experimental
 */
export class FlowOutOfOrder extends taggedError<
  FlowOutOfOrder,
  { readonly brand: unique symbol }
>()(
  "FlowOutOfOrder",
  { flow: Schema.String, from: Schema.Finite, to: Schema.Finite },
  { identifier: "FlowOutOfOrder" },
) {}

/**
 * @hime5 plover.flow-step.flow-move
 * @stability experimental
 */
export interface FlowMove {
  readonly flow: string;
  readonly from: number;
  readonly to: number;
}

/** @hime5 plover.drizzle-d1.start */
const START = 0;

const ofSubject = (scope: Within, flow: string): readonly [SQL, SQL] => [
  eq(ploverFlowSteps.flow, flow),
  eq(ploverFlowSteps.subject, scope.subject),
];

const moved = (
  scope: Within,
  { flow, from, to }: FlowMove,
): Effect.Effect<readonly Readonly<{ step: number }>[], EffectDrizzleQueryError> => {
  if (from === START) {
    return scope.db
      .insert(ploverFlowSteps)
      .values({ flow, subject: scope.subject, step: to })
      .onConflictDoUpdate({
        target: [ploverFlowSteps.flow, ploverFlowSteps.subject],
        set: { step: to },
        setWhere: eq(ploverFlowSteps.step, START),
      })
      .returning({ step: ploverFlowSteps.step });
  }
  return scope.db
    .update(ploverFlowSteps)
    .set({ step: to })
    .where(and(...ofSubject(scope, flow), eq(ploverFlowSteps.step, from)))
    .returning({ step: ploverFlowSteps.step });
};

/**
 * @stability experimental
 */
export const advanceFlow =
  (scope: Within) =>
  (move: FlowMove): Effect.Effect<void, FlowOutOfOrder | EffectDrizzleQueryError> =>
    moved(scope, move).pipe(
      Effect.flatMap((rows) => {
        if (Arr.isReadonlyArrayNonEmpty(rows)) {
          return Effect.void;
        }
        return Effect.fail(FlowOutOfOrder.make(move));
      }),
    );

/**
 * @stability experimental
 */
export const flowStep =
  (scope: Within) =>
  (flow: string): Effect.Effect<number, EffectDrizzleQueryError> =>
    scope.db
      .select({ step: ploverFlowSteps.step })
      .from(ploverFlowSteps)
      .where(and(...ofSubject(scope, flow)))
      .pipe(
        Effect.map((rows) =>
          Arr.head(rows).pipe(Option.match({ onNone: () => START, onSome: (row) => row.step })),
        ),
      );
