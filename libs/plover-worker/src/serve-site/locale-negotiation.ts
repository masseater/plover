import type { Localization, ShownLocale } from "@r_masseater/plover-model/i18n";
import {
  CurrentLocale,
  PSEUDO_LOCALE,
  UiExecutor,
  localizedExecutor,
} from "@r_masseater/plover-model/i18n";
import {
  Array as Arr,
  Effect,
  Number as Num,
  Option,
  Order,
  Record as Rec,
  String as Str,
  pipe,
} from "effect";
import type { Layer } from "effect";
import { Headers, HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http";

import { apps } from "#/implementations/index.ts";

/**
 * @hime5 plover.locale-negotiation.locale-query
 * @internal
 */
export const LOCALE_QUERY = "lang";

/**
 * @hime5 plover.locale-negotiation.locale-cookie
 * @internal
 */
export const LOCALE_COOKIE = "plover-lang";

/** @hime5 plover.locale-negotiation.year */
const YEAR = 31_536_000;

/** @hime5 plover.locale-negotiation.weight */
const WEIGHT = "q=";

/** @hime5 plover.locale-negotiation.refused */
const REFUSED = 0;

/** @hime5 plover.locale-negotiation.full-weight */
const FULL_WEIGHT = 1;

/**
 * @hime5 plover.locale-negotiation.asked
 * @internal
 */
export interface Asked {
  readonly query: Option.Option<string>;
  readonly cookie: Option.Option<string>;
  readonly acceptLanguage: Option.Option<string>;
}

/** @hime5 plover.locale-negotiation.weighted */
interface Weighted {
  readonly tag: string;
  readonly weight: number;
}

const known =
  (i18n: Localization) =>
  (asked: string): Option.Option<ShownLocale> => {
    if (asked === PSEUDO_LOCALE) {
      return Option.some(PSEUDO_LOCALE);
    }
    return pipe(
      i18n.locales,
      Arr.findFirst((locale) => locale === asked),
    );
  };

const weightOf = (parameters: readonly string[]): number =>
  pipe(
    parameters,
    Arr.findFirst(Str.startsWith(WEIGHT)),
    Option.flatMap((parameter) => Num.parse(Str.slice(WEIGHT.length)(parameter))),
    Option.getOrElse(() => FULL_WEIGHT),
  );

const weighted = (range: string): Weighted => {
  const [tag, ...parameters] = pipe(Str.split(";")(range), Arr.map(Str.trim));
  const [primary] = Str.split("-")(tag);
  return { tag: Str.toLowerCase(primary), weight: weightOf(parameters) };
};

const accepted = (i18n: Localization, header: string): Option.Option<ShownLocale> =>
  pipe(
    Str.split(",")(header),
    Arr.map(weighted),
    Arr.filter(({ weight }) => weight > REFUSED),
    Arr.sortWith(({ weight }) => weight, Order.flip(Num.Order)),
    Arr.findFirst(({ tag }) => known(i18n)(tag)),
  );

/** @internal */
export const negotiated = (i18n: Localization, asked: Asked): ShownLocale =>
  pipe(
    asked.query,
    Option.flatMap(known(i18n)),
    Option.orElse(() => pipe(asked.cookie, Option.flatMap(known(i18n)))),
    Option.orElse(() =>
      pipe(
        asked.acceptLanguage,
        Option.flatMap((header) => accepted(i18n, header)),
      ),
    ),
    Option.getOrElse((): ShownLocale => i18n.defaultLocale),
  );

const askedOf = (request: HttpServerRequest.HttpServerRequest): Asked => ({
  query: pipe(
    HttpServerRequest.toURL(request),
    Option.flatMap((url) => Option.fromNullishOr(url.searchParams.get(LOCALE_QUERY))),
  ),
  cookie: Rec.get(request.cookies, LOCALE_COOKIE),
  acceptLanguage: Headers.get(request.headers, "accept-language"),
});

const remembered =
  (asked: Asked, locale: ShownLocale) =>
  (response: HttpServerResponse.HttpServerResponse): HttpServerResponse.HttpServerResponse => {
    if (Option.isNone(asked.query) || Option.contains(asked.cookie, locale)) {
      return response;
    }
    return HttpServerResponse.setCookieUnsafe(response, LOCALE_COOKIE, locale, {
      path: "/",
      maxAge: YEAR,
      sameSite: "lax",
      secure: true,
    });
  };

const localized = (i18n: Localization): Layer.Layer<never, never, HttpRouter.HttpRouter> =>
  HttpRouter.middleware(
    (effect) =>
      HttpServerRequest.HttpServerRequest.pipe(
        Effect.flatMap((request) => {
          const asked = askedOf(request);
          const locale = negotiated(i18n, asked);
          return effect.pipe(
            Effect.map(remembered(asked, locale)),
            Effect.provideService(CurrentLocale, Option.some(locale)),
            Effect.provideService(UiExecutor, localizedExecutor(locale)),
          );
        }),
      ),
    { global: true },
  );

/**
 * @hime5 plover.locale-negotiation.locale-layer
 * @internal
 */
export const localeLayer = pipe(
  Arr.head(apps),
  Option.map(({ i18n }) => localized(i18n)),
  Option.getOrElse(() => HttpRouter.addAll([])),
);
