import { Option, Schema, pipe } from "effect";
import { Mount, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

import { TrackEnd } from "#/behaviors/index.ts";
import { describePart, does } from "#/describe-part/index.ts";
import { flags, only, spoken } from "#/flag.ts";

/**
 * @hime5 dorvelin.load-more.props
 * @stability experimental
 */
export const LoadMoreProps = Schema.Struct({
  count: Schema.Finite,
  loading: Schema.optional(Schema.Boolean),
});

/**
 * @hime5 dorvelin.load-more.events
 * @stability experimental
 */
export const LoadMoreEvents = UiSchema.TaggedEnum({ RequestedMore: {} });

/** @stability experimental */
export const loadMoreEvents = (): typeof LoadMoreEvents => LoadMoreEvents;

/** @hime5 dorvelin.load-more.message */
const LoadMoreMessage = UiSchema.TaggedEnum({
  Seen: { shown: Schema.Boolean },
  Freed: {},
  Grown: {},
});

const Headless = Html.component({
  name: "DorvelinLoadMore",
  props: LoadMoreProps,
  model: Schema.Struct({ waiting: Schema.Boolean }),
  message: LoadMoreMessage,
  events: LoadMoreEvents,
  restore: false,
}).make({
  init: () => ({ waiting: false }),
  onPropsChange: ({ count, loading }, previous) => {
    if (count !== previous.count) {
      return LoadMoreMessage.Grown();
    }
    return Option.getOrUndefined(
      only(previous.loading === true && loading !== true, LoadMoreMessage.Freed()),
    );
  },
  update: {
    Seen: (step, { shown }) => {
      const loading = step.props.loading === true;
      const next = step.evolve({ waiting: shown && loading });
      if (shown && !loading) {
        return next.emit(LoadMoreEvents.RequestedMore());
      }
      return next;
    },
    Grown: (step) => step.evolve({ waiting: false }),
    Freed: (step) => {
      if (step.model.waiting) {
        return step.evolve({ waiting: false }).emit(LoadMoreEvents.RequestedMore());
      }
      return step.model;
    },
  },
  parts: (part) => {
    const { count, loading = false } = part.props;
    const seen = pipe(
      TrackEnd({ count }),
      Mount.map((shown) => LoadMoreMessage.Seen({ shown })),
    );
    return {
      loading,
      end: part.part("div", (element) =>
        element
          .attrs({
            ...spoken({ "aria-busy": loading }),
            ...flags({ "data-loading": loading }),
            "data-count": String(count),
          })
          .onMount(seen),
      ),
    };
  },
});

/** @stability experimental */
export const LoadMore = describePart(Headless, {
  kind: "load-more",
  anchors: ["end"],
  face: ({ loading }) => ({ busy: loading, more: true }),
  actions: { more: does("Load more of the list.", () => LoadMoreEvents.RequestedMore()) },
});
