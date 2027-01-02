import {
  Function,
  Array as Arr,
  Number as Num,
  Option,
  Predicate,
  Result,
  Schema,
  pipe,
} from "effect";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

import { describePart, sets } from "#/describe-part/index.ts";
import { flags, only, spoken, when } from "#/flag.ts";
import { BOTH_SIDES, FULL_SHARE, PAIR_SIZE, PLACE_STEP, SINGLE_UNIT } from "#/numbers.ts";

/**
 * @hime5 dorvelin.pagination.page-href
 * @stability experimental
 */
export type PageHref = (page: number) => string;

/** @hime5 dorvelin.pagination.href-schema */
const HrefSchema = Schema.declare((value: unknown): value is PageHref =>
  Predicate.isFunction(value),
);

/**
 * @hime5 dorvelin.pagination.props
 * @stability experimental
 */
export const PaginationProps = Schema.Struct({
  page: Schema.Finite,
  pages: Schema.Finite,
  siblings: Schema.optional(Schema.Finite),
  boundaries: Schema.optional(Schema.Finite),
  label: Schema.optional(Schema.String),
  href: Schema.optional(HrefSchema),
  disabled: Schema.optional(Schema.Boolean),
});

type Props = typeof PaginationProps.Type;

/**
 * @hime5 dorvelin.pagination.events
 * @stability experimental
 */
export const PaginationEvents = UiSchema.TaggedEnum({ Requested: { page: Schema.Finite } });

/** @stability experimental */
export const paginationEvents = (): typeof PaginationEvents => PaginationEvents;

/**
 * @hime5 dorvelin.pagination.page-item
 * @stability experimental
 */
export type PageItem =
  | { readonly kind: "page"; readonly page: number }
  | { readonly kind: "gap"; readonly after: number };

const spanned = (from: number, to: number): readonly number[] => {
  if (from > to) {
    return [];
  }
  return Arr.range(from, to);
};

/** @stability experimental */
export const pageItems = ({
  page,
  pages,
  siblings = SINGLE_UNIT,
  boundaries = SINGLE_UNIT,
}: Pick<
  typeof PaginationProps.Type,
  "page" | "pages" | "siblings" | "boundaries"
>): readonly PageItem[] => {
  const around = siblings * BOTH_SIDES + PLACE_STEP;
  const start = pipe(
    page - siblings,
    Num.clamp({
      minimum: SINGLE_UNIT,
      maximum: Math.max(pages - around - boundaries, SINGLE_UNIT),
    }),
  );
  const end = pipe(
    page + siblings,
    Num.clamp({ minimum: Math.min(around + boundaries + PLACE_STEP, pages), maximum: pages }),
  );
  const shown = pipe(
    [
      ...spanned(SINGLE_UNIT, Math.min(boundaries, pages)),
      ...spanned(start, end),
      ...spanned(Math.max(pages - boundaries + PLACE_STEP, SINGLE_UNIT), pages),
    ],
    Arr.dedupe,
    Arr.sortBy(Num.Order),
  );
  return pipe(
    shown,
    Arr.flatMap((number, index): readonly PageItem[] => {
      const last = pipe(
        Arr.get(shown, index - PLACE_STEP),
        Option.getOrElse(() => number - PLACE_STEP),
      );
      const own: PageItem = { kind: "page", page: number };
      if (number - last === FULL_SHARE) {
        return [own];
      }
      if (number - last === PAIR_SIZE) {
        return [{ kind: "page", page: last + PLACE_STEP }, own];
      }
      return [{ kind: "gap", after: last }, own];
    }),
  );
};

const isPage = ({ pages }: Props, page: number): boolean =>
  Number.isInteger(page) && pipe(page, Num.between({ minimum: SINGLE_UNIT, maximum: pages }));

const hrefFor = (props: Props, page: number): Option.Option<string> =>
  pipe(
    Option.fromUndefinedOr(props.href),
    Option.filter(() => isPage(props, page) && props.disabled !== true),
    Option.map((href) => href(page)),
  );

const Headless = Html.component({
  name: "Pagination",
  props: PaginationProps,
  model: Schema.Null,
  message: PaginationEvents,
  events: PaginationEvents,
  restore: false,
}).make({
  init: Function.constNull,
  update: {
    Requested: (step, { page }) => step.emit(PaginationEvents.Requested({ page })),
  },
  parts: (part) => {
    const { props } = part;
    const { page: current, label = "Pagination", disabled = false } = props;
    const turnable = (page: number): boolean =>
      !disabled && isPage(props, page) && page !== current;
    const turned = (page: number): typeof PaginationEvents.Type | undefined =>
      Option.getOrUndefined(only(turnable(page), PaginationEvents.Requested({ page })));
    const link = part.part("a", (element, page: number) =>
      element
        .attrs({
          href: Option.getOrUndefined(hrefFor(props, page)),
          ...when(page === current, { "aria-current": "page" }),
          ...spoken({ "aria-disabled": !isPage(props, page) || disabled }),
          ...flags({ "data-current": page === current }),
        })
        .on(
          "click",
          ({ ctrl, meta, shift }) =>
            Option.getOrUndefined(only(!ctrl && !meta && !shift, turned(page))),
          {
            preventDefault: true,
          },
        ),
    );
    const button = part.part("button", (element, page: number) =>
      element
        .attrs({
          type: "button",
          ...when(page === current, { "aria-current": "page" }),
          ...flags({ "data-current": page === current }),
        })
        .disabled(disabled || !isPage(props, page))
        .on("click", () => turned(page)),
    );
    return {
      items: pageItems(props),
      previousPage: current - PLACE_STEP,
      nextPage: current + PLACE_STEP,
      root: part.part("nav", (element) => element.attr("aria-label", label)),
      gap: part.part("span", (element) => element.attr("aria-hidden", "true")),
      link,
      button,
    };
  },
});

/** @stability experimental */
export const Pagination = describePart(Headless, {
  kind: "pagination",
  anchors: ["root"],
  face: ({ page, pages, disabled }) => ({ value: page, min: 1, max: pages, disabled }),
  actions: {
    set: sets("Go to a page.", Schema.Finite, (props: Props, page) => {
      if (!isPage(props, page)) {
        return Result.fail(`there is no page ${page}`);
      }
      return Result.succeed(PaginationEvents.Requested({ page }));
    }),
  },
});
