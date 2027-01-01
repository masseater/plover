import { Array as Arr, Option, pipe } from "effect";
import type { AnySpan } from "effect/Tracer";

/** @hime5 plover.span-windows.capacity */
const CAPACITY = 1000;

/**
 * @hime5 plover.span-windows.span-window
 * @internal
 */
export interface SpanWindow {
  readonly url: Option.Option<string>;
  readonly from: number;
  readonly to: number;
  readonly span: AnySpan;
}

/** @hime5 plover.span-windows.loaded */
type Loaded = Pick<PerformanceResourceTiming, "name" | "fetchStart" | "responseEnd">;

/**
 * @hime5 plover.span-windows.span-windows
 * @internal
 */
export interface SpanWindows {
  readonly add: (added: SpanWindow) => void;
  readonly spanOf: (entry: Loaded) => Option.Option<AnySpan>;
}

/** @internal */
export const spanWindows = (): SpanWindows => {
  const state: { fetches: readonly SpanWindow[]; load: Option.Option<SpanWindow> } = {
    fetches: [],
    load: Option.none(),
  };
  const taken = (entry: Loaded, { from, to }: SpanWindow): boolean =>
    entry.fetchStart >= from && entry.responseEnd <= to;
  return {
    add: (added): void => {
      if (Option.isNone(added.url)) {
        state.load = Option.some(added);
      } else {
        state.fetches = pipe(state.fetches, Arr.append(added), Arr.takeRight(CAPACITY));
      }
    },
    spanOf: (entry): Option.Option<AnySpan> => {
      const fetched = pipe(
        state.fetches,
        Arr.findFirst((one) => Option.contains(one.url, entry.name) && taken(entry, one)),
      );
      if (Option.isSome(fetched)) {
        state.fetches = pipe(
          state.fetches,
          Arr.filter((one) => one !== fetched.value),
        );
      }
      return pipe(
        fetched,
        Option.orElse(() =>
          pipe(
            state.load,
            Option.filter((load) => taken(entry, load)),
          ),
        ),
        Option.map(({ span }) => span),
      );
    },
  };
};
