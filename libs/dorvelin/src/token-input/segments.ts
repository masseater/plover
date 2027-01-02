import { Array as Arr, Equal, Option, Schema, String as Str, pipe } from "effect";
import { UiSchema } from "effect/ui";

import { AFTER_HEAD, LOWEST_ALLOWED, ORIGIN, SINGLE_UNIT, START_INDEX } from "#/numbers.ts";

/**
 * @hime5 dorvelin.token-input.token
 * @stability experimental
 */
export const InputToken = Schema.Struct({
  value: Schema.String,
  label: Schema.String,
  kind: Schema.optional(Schema.String),
});

/** @stability experimental */
export const inputTokenSchema = (): typeof InputToken => InputToken;

/** @stability experimental */
export type Token = typeof InputToken.Type;

/**
 * @hime5 dorvelin.token-input.segment
 * @stability experimental
 */
export const TextSegment = UiSchema.TaggedEnum({
  Words: { text: Schema.String },
  Token: { token: InputToken },
});

/** @stability experimental */
export const textSegmentSchema = (): typeof TextSegment => TextSegment;

/** @internal */
export type Segment = typeof TextSegment.Type;

const joined = (segments: readonly Segment[], next: Segment): readonly Segment[] => {
  const last = Arr.last(segments);
  if (
    Option.isSome(last) &&
    TextSegment.guards.Words(last.value) &&
    TextSegment.guards.Words(next)
  ) {
    const text = last.value.text + next.text;
    return [...Arr.dropRight(segments, AFTER_HEAD), TextSegment.Words({ text })];
  }
  return [...segments, next];
};

const isWritten = (segment: Segment): boolean =>
  TextSegment.match(segment, {
    Words: ({ text }) => Str.isNonEmpty(text),
    Token: () => true,
  });

/** @internal */
export const tidied = (segments: readonly Segment[]): readonly Segment[] => {
  const state: { tidy: readonly Segment[] } = { tidy: [] };
  for (const segment of pipe(segments, Arr.filter(isWritten))) {
    state.tidy = joined(state.tidy, segment);
  }
  return state.tidy;
};

/** @internal */
export const isSameText = (first: readonly Segment[], second: readonly Segment[]): boolean =>
  Equal.equals(tidied(first), tidied(second));

/** @stability experimental */
export const plainText = (segments: readonly Segment[]): string =>
  pipe(
    segments,
    Arr.map((segment) =>
      TextSegment.match(segment, {
        Words: ({ text }) => text,
        Token: ({ token }) => token.label,
      }),
    ),
    Arr.join(""),
  );

const sizeOf = (segment: Segment): number =>
  TextSegment.match(segment, {
    Words: ({ text }) => Str.length(text),
    Token: () => SINGLE_UNIT,
  });

/**
 * @hime5 dorvelin.token-input.stretch
 * @stability experimental
 */
export interface Stretch {
  readonly start: number;
  readonly end: number;
}

const cut = (segment: Segment, { start, end }: Stretch): readonly Segment[] =>
  TextSegment.match(segment, {
    Words: ({ text }): readonly Segment[] => {
      const from = Math.max(start, LOWEST_ALLOWED);
      const to = Math.max(end, LOWEST_ALLOWED);
      return [TextSegment.Words({ text: pipe(text, Str.slice(from, to)) })];
    },
    Token: (): readonly Segment[] =>
      pipe(
        [segment],
        Arr.filter(() => start <= ORIGIN && end > ORIGIN),
      ),
  });

const between = (segments: readonly Segment[], { start, end }: Stretch): readonly Segment[] => {
  const [, parts] = Arr.mapAccum(segments, START_INDEX, (from, segment) => [
    from + sizeOf(segment),
    cut(segment, { start: start - from, end: end - from }),
  ]);
  return Arr.flatten(parts);
};

/** @hime5 dorvelin.token-input.everything */
const ENDLESS = Number.POSITIVE_INFINITY;

/** @hime5 dorvelin.token-input.text-end */
const TEXT_END: Stretch = { start: ENDLESS, end: ENDLESS };

const gapBefore = (after: string): string => {
  if (/^\s/u.test(after)) {
    return "";
  }
  return " ";
};

const segmentPut = (
  segments: readonly Segment[],
  at: Stretch | null,
  put: Segment,
): readonly Segment[] => {
  const { start, end } = at ?? TEXT_END;
  const after = between(segments, { start: end, end: ENDLESS });
  const gap = pipe(after, plainText, gapBefore);
  return tidied([
    ...between(segments, { start: START_INDEX, end: start }),
    put,
    TextSegment.Words({ text: gap }),
    ...after,
  ]);
};

/** @stability experimental */
export const tokenPut = (
  segments: readonly Segment[],
  at: Stretch | null,
  token: Token,
): readonly Segment[] => segmentPut(segments, at, TextSegment.Token({ token }));

/** @stability experimental */
export const wordsPut = (
  segments: readonly Segment[],
  at: Stretch | null,
  text: string,
): readonly Segment[] => segmentPut(segments, at, TextSegment.Words({ text }));

/** @stability experimental */
export const textPut = (text: string, at: Stretch | null, put: string): string => {
  const { start, end } = at ?? TEXT_END;
  const after = pipe(text, Str.slice(end));
  return `${pipe(text, Str.slice(START_INDEX, start))}${put}${gapBefore(after)}${after}`;
};
