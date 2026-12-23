import { Schema, pipe } from "effect";
import { Mount, UiSchema } from "effect/ui";
import { Html, HtmlMount } from "effect/ui/html";

import { describePart, does } from "#/describe-part/index.ts";
import { flag, said, stateless } from "#/flag.ts";

/** @hime5 dorvelin.listbox-extras.ahead */
const AHEAD = { rootMargin: "200px" } as const;

/**
 * @hime5 dorvelin.listbox-extras.load-more-props
 * @stability experimental
 */
export const LoadMoreProps = Schema.Struct({
  count: Schema.Finite,
  loading: Schema.optional(Schema.Boolean),
});

/**
 * @hime5 dorvelin.listbox-extras.load-more-events
 * @stability experimental
 */
export const LoadMoreEvents = UiSchema.TaggedEnum({ RequestedMore: {} });

/** @stability experimental */
export const loadMoreEvents = (): typeof LoadMoreEvents => LoadMoreEvents;

/** @hime5 dorvelin.listbox-extras.load-more-message */
const LoadMoreMessage = UiSchema.TaggedEnum({ Seen: { shown: Schema.Boolean } });

/** @hime5 dorvelin.listbox-extras.load-more-headless */
const Headless = Html.component({
  name: "DorvelinLoadMore",
  props: LoadMoreProps,
  model: Schema.Null,
  message: LoadMoreMessage,
  events: LoadMoreEvents,
  restore: false,
}).make({
  init: stateless,
  update: {
    Seen: (step, { shown }) => {
      if (shown && step.props.loading !== true) {
        return step.emit(LoadMoreEvents.RequestedMore());
      }
      return step.model;
    },
  },
  parts: (part) => {
    const { count, loading = false } = part.props;
    const seen = pipe(
      HtmlMount.OnScreen(AHEAD),
      Mount.map((shown) => LoadMoreMessage.Seen({ shown })),
    );
    return {
      loading,
      end: part.part("div", (element) =>
        element
          .attrs({
            "aria-busy": said(loading),
            "data-loading": flag(loading),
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
