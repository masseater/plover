import { Effect, Option, Schema } from "effect";
import { Query } from "effect/ui";

import { rememberCursor } from "#/remote-service/index.ts";

/** @hime5 plover.feed.double.opening-page */
const OPENING_PAGE = 1;

/** @hime5 plover.feed.double.page-step */
const PAGE_STEP = 1;

/** @hime5 plover.feed.double.page */
const Page = Schema.Struct({
  items: Schema.Array(Schema.Finite),
  next: Schema.optionalKey(Schema.Finite),
});

/**
 * @hime5 plover.feed.double.last-page
 * @stability experimental
 */
export const LAST_PAGE = 3;

/** @stability experimental */
export class Feed extends Query.InfiniteService<Feed>()("Feed", {
  args: { room: Schema.String },
  page: Page,
  items: (page) => page.items,
  key: String,
  cursor: Schema.Finite,
  next: (page) => Option.fromUndefinedOr(page.next),
  staleTime: 0,
}) {}

rememberCursor(Feed, Schema.Finite);

const pageAt = (index: number): typeof Page.Type => {
  if (index < LAST_PAGE) {
    return { items: [index], next: index + PAGE_STEP };
  }
  return { items: [index] };
};

const fetched = (
  _args: Readonly<{ room: string }>,
  cursor: Option.Option<number>,
): Effect.Effect<typeof Page.Type> =>
  cursor.pipe(
    Option.getOrElse(() => OPENING_PAGE),
    pageAt,
    Effect.succeed,
  );

/**
 * @hime5 plover.feed.double.feed-live
 * @stability experimental
 */
export const FeedLive = Feed.toLayer(Effect.succeed(fetched));
