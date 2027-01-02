import {
  Effect,
  Function,
  Array as Arr,
  Boolean as Bool,
  DateTime,
  Option,
  Result,
  Schema,
  pipe,
} from "effect";
import { Html } from "effect/ui/html";

import { behavior } from "#/behaviors/index.ts";
import { describeAs, itemNamed, performs } from "#/describe-part/index.ts";
import { spoken, when } from "#/flag.ts";
import { KEY } from "#/keys.ts";
import { PLACE_STEP, SINGLE_UNIT } from "#/numbers.ts";

/**
 * @hime5 dorvelin.timeline.event-span
 * @stability experimental
 */
export const TimelineItem = Schema.Struct({
  value: Schema.String,
  label: Schema.String,
  at: Schema.optional(Schema.DateTimeUtc),
});

/**
 * @hime5 dorvelin.timeline.props
 * @stability experimental
 */
export const TimelineProps = Schema.Struct({
  items: Schema.Array(TimelineItem),
  label: Schema.optional(Schema.String),
  feed: Schema.optional(Schema.Boolean),
  loading: Schema.optional(Schema.Boolean),
  total: Schema.optional(Schema.Finite),
  locale: Schema.optional(Schema.String),
  timeZone: Schema.optional(Schema.String),
  format: Schema.optional(
    Schema.declare(
      (value: unknown): value is Intl.DateTimeFormatOptions => typeof value === "object",
    ),
  ),
});

type Props = typeof TimelineProps.Type;

/** @hime5 dorvelin.timeline.page-keys */
const PAGE_KEYS = new Map<string, number>([
  [KEY.PageDown, SINGLE_UNIT],
  [KEY.PageUp, -PLACE_STEP],
]);

const MoveArticles = behavior<never>()("DorvelinMoveArticles", {}, ({ node, signal }) =>
  Effect.sync(() => {
    node.addEventListener(
      "keydown",
      (event) => {
        const articles = Arr.fromIterable(node.querySelectorAll<HTMLElement>("[role=article]"));
        const { activeElement } = node.ownerDocument;
        const at = pipe(
          articles,
          Arr.findFirstIndex((article) => article.contains(activeElement)),
        );
        const by = Option.fromUndefinedOr(PAGE_KEYS.get(event.key));
        const next = pipe(
          Option.all([by, at]),
          Option.flatMap(([step, place]) => Arr.get(articles, place + step)),
        );
        if (Option.isSome(next)) {
          event.preventDefault();
          next.value.focus();
        }
      },
      { signal },
    );
  }),
);

const itemIn = (props: Props, value: string): Option.Option<typeof TimelineItem.Type> =>
  pipe(
    props.items,
    Arr.findFirst((item) => item.value === value),
  );

const placeOf = ({ items }: Props, value: string): string =>
  pipe(
    items,
    Arr.findFirstIndex((item) => item.value === value),
    Option.map((index) => String(index + PLACE_STEP)),
    Option.getOrElse(() => ""),
  );

const timeOf = (props: Props, value: string): Option.Option<DateTime.DateTime> =>
  pipe(
    itemIn(props, value),
    Option.flatMap(({ at }) => Option.fromUndefinedOr(at)),
  );

/** @hime5 dorvelin.timeline.medium */
const MEDIUM: Intl.DateTimeFormatOptions = { dateStyle: "medium", timeStyle: "short" };

const timeShown = (props: Props, value: string): string => {
  const { locale, timeZone = "UTC", format = MEDIUM } = props;
  const drawn = new Intl.DateTimeFormat(locale, { ...format, timeZone });
  return pipe(
    timeOf(props, value),
    Option.map((at) => drawn.format(DateTime.toDate(at))),
    Option.getOrElse(() => ""),
  );
};

const Headless = Html.component({
  name: "Timeline",
  props: TimelineProps,
  model: Schema.Null,
  message: Schema.Never,
  restore: false,
}).make({
  init: Function.constNull,
  update: {},
  parts: (part) => {
    const { props } = part;
    const { items, feed = false, loading = false, label, total = Arr.length(items) } = props;
    return {
      items,
      root: part.part("div", (element) =>
        element
          .attrs({
            role: Bool.match(feed, {
              onFalse: () => "list" as const,
              onTrue: () => "feed" as const,
            }),
            "aria-label": label,
            ...spoken({ "aria-busy": loading }),
          })
          .onMount(MoveArticles({})),
      ),
      item: part.part("div", (element, value: string) =>
        element.attrs({
          role: Bool.match(feed, {
            onFalse: () => "listitem" as const,
            onTrue: () => "article" as const,
          }),
          ...when(feed, { tabindex: "0" }),
          ...when(feed, { "aria-labelledby": part.id("label", value) }),
          "aria-posinset": placeOf(props, value),
          "aria-setsize": String(total),
        }),
      ),
      label: part.part((element, value: string) => element.attr("id", part.id("label", value))),
      time: part.part("time", (element, value: string) =>
        element
          .attr(
            "datetime",
            pipe(timeOf(props, value), Option.map(DateTime.formatIso), Option.getOrUndefined),
          )
          .children(timeShown(props, value)),
      ),
      connector: part.part("span", (element) => element.attr("aria-hidden", "true")),
    };
  },
});

/** @stability experimental */
export const Timeline = describeAs(Headless, {
  kind: "timeline",
  anchors: ["root"],
  items: ["item"],
  face: (props: Props) => ({ options: props.items, busy: props.loading }),
  actions: {
    show: performs("Scroll to one event.", Schema.String, (element, value) =>
      pipe(
        itemNamed(element, "item", value),
        Result.fromOption(() => `no event ${value}`),
        Result.map((item) => {
          item.scrollIntoView({ block: "center" });
          return item;
        }),
      ),
    ),
  },
});
