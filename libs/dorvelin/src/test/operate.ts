import { Effect, Schedule, Schema, pipe } from "effect";
import type { Page } from "playwright-core";

import { told } from "./stage-page.ts";

/**
 * @hime5 dorvelin.stage.asked-step
 * @internal
 */
export interface AskedStep {
  readonly part: string;
  readonly action?: string;
  readonly value?: unknown;
  readonly expect?: unknown;
}

/** @hime5 dorvelin.stage.report */
const Report = Schema.Struct({ outcome: Schema.String, reason: Schema.optional(Schema.String) });

/** @hime5 dorvelin.stage.acted */
const Acted = Schema.Struct({ ok: Schema.Boolean, steps: Schema.Array(Report) });

/** @hime5 dorvelin.stage.option */
const Choice = Schema.Struct({ value: Schema.String });

/** @hime5 dorvelin.stage.view */
const View = Schema.Struct({
  ref: Schema.String,
  kind: Schema.String,
  name: Schema.String,
  value: Schema.optional(Schema.Unknown),
  actions: Schema.Array(Schema.String),
});

/** @hime5 dorvelin.stage.listed */
const Listed = Schema.Struct({
  parts: Schema.Array(View),
  options: pipe(Schema.Array(Choice), Schema.optional),
});

/** @hime5 dorvelin.stage.decode-acted */
const decodeActed = Schema.decodeUnknownEffect(Schema.Tuple([Acted]));

/** @hime5 dorvelin.stage.decode-listed */
const decodeListed = Schema.decodeUnknownEffect(Schema.Tuple([Listed]));

/** @internal */
export const acted = (page: Page, steps: readonly AskedStep[]): Effect.Effect<typeof Acted.Type> =>
  pipe(
    told(page, "call", ["screen_act", { steps }]),
    Effect.flatMap(decodeActed),
    Effect.map(([result]) => result),
    Effect.orDie,
  );

/** @internal */
export const listed = (page: Page): Effect.Effect<typeof Listed.Type> =>
  pipe(
    told(page, "call", ["screen_list", {}]),
    Effect.flatMap(decodeListed),
    Effect.map(([result]) => result),
    Effect.orDie,
  );

/** @internal */
export const searched = (
  page: Page,
  input: Readonly<Record<string, unknown>>,
): Effect.Effect<typeof Listed.Type> =>
  pipe(
    told(page, "call", ["screen_search", input]),
    Effect.flatMap(decodeListed),
    Effect.map(([result]) => result),
    Effect.orDie,
  );

/** @hime5 dorvelin.stage.patience */
const PATIENCE = { times: 80, schedule: Schedule.spaced("25 millis") } as const;

/** @internal */
export const reaches = (page: Page, step: AskedStep): Effect.Effect<typeof Acted.Type> =>
  pipe(
    acted(page, [step]),
    Effect.repeat({ until: ({ ok }) => ok, ...PATIENCE }),
    Effect.andThen(acted(page, [step])),
  );

const pressedOne = (page: Page, key: string): Effect.Effect<void> =>
  pipe(
    Effect.promise(() => page.keyboard.press(key)),
    Effect.andThen(Effect.sleep("30 millis")),
  );

/** @internal */
export const pressed = (page: Page, keys: readonly string[]): Effect.Effect<void> =>
  Effect.forEach(keys, (key) => pressedOne(page, key), { discard: true, concurrency: 1 });

/** @hime5 dorvelin.stage.decode-lines */
const decodeLines = Schema.decodeUnknownEffect(Schema.Array(Schema.String));

/** @internal */
export const lines = (page: Page, name: string): Effect.Effect<readonly string[]> =>
  pipe(told(page, name), Effect.flatMap(decodeLines), Effect.orDie);
