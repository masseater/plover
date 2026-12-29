import { decodedPath } from "@r_masseater/plover-model/app-definition";
import { Array as Arr, Hash, Option, Order, String as Str, pipe } from "effect";

const segmentsOf = Str.split("/");

const isParam = Str.startsWith(":");

/** @internal */
export const matches =
  (route: string) =>
  (path: string): boolean => {
    const wanted = segmentsOf(route);
    const given = segmentsOf(path);
    return (
      wanted.length === given.length &&
      pipe(
        Arr.zip(wanted, given),
        Arr.every(([part, value]) => isParam(part) || part === value),
      )
    );
  };

/** @internal */
export const sampleKeyOf =
  (routes: readonly string[]) =>
  (page: string): string => {
    if (Arr.contains(routes, page)) {
      return page;
    }
    return pipe(
      routes,
      Arr.filter(Str.includes(":")),
      Arr.findFirst((route) => matches(route)(page)),
      Option.getOrElse(() => page),
    );
  };

const rankOf =
  (seed: number) =>
  (page: string): number =>
    Hash.string(`${seed.toString()}:${page}`);

const byRank = (seed: number): Order.Order<string> => Order.mapInput(Order.Number, rankOf(seed));

/** @internal */
export const sampleOf =
  (routes: readonly string[], seed: number) =>
  (pages: readonly string[]) =>
  (route: string): Option.Option<string> =>
    pipe(
      pages,
      Arr.filter((page) => sampleKeyOf(routes)(page) === route),
      Arr.match({
        onEmpty: Option.none,
        onNonEmpty: (found) => Option.some(Arr.min(found, byRank(seed))),
      }),
    );

/** @internal */
export const sampledPages =
  (routes: readonly string[], seed: number) =>
  (pages: readonly string[]): readonly string[] => {
    const deduped = Arr.dedupe(pages);
    return pipe(
      deduped,
      Arr.map(sampleKeyOf(routes)),
      Arr.dedupe,
      Arr.map(sampleOf(routes, seed)(deduped)),
      Arr.getSomes,
    );
  };

/** @internal */
export const visitedPages =
  (routes: readonly string[], seed: number) =>
  (prerendered: readonly string[]): readonly string[] => {
    const literal = pipe(
      routes,
      Arr.filter((route) => !Str.includes(":")(route)),
    );
    return pipe(
      routes,
      Arr.map(sampleOf(routes, seed)([...literal, ...prerendered])),
      Arr.getSomes,
    );
  };

/** @internal */
export const isAmong =
  (pages: ReadonlySet<string>) =>
  (path: string): boolean =>
    pages.has(decodedPath(path));
