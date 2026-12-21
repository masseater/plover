import { Array as Arr, Option, Order, String as Str, pipe } from "effect";

/** @hime5 plover.source-maps.map-extension */
const MAP_EXTENSION = ".map";

/** @hime5 plover.source-maps.absolute-url */
const ABSOLUTE_URL = /^[a-z][\d+.a-z-]*:/iu;

/** @hime5 plover.source-maps.by-length */
const BY_LENGTH = Order.mapInput(Order.Number, Str.length);

const pathOf = (location: string): string => {
  if (ABSOLUTE_URL.test(location)) {
    return new URL(location).pathname;
  }
  return location;
};

/** @internal */
export const clientMapKey = (base: string, location: string): Option.Option<string> => {
  const path = pathOf(location);
  if (Str.startsWith(base)(path)) {
    return Option.some(`${Str.slice(base.length)(path)}${MAP_EXTENSION}`);
  }
  if (Str.startsWith("/")(path)) {
    return Option.none();
  }
  return Option.some(`${path}${MAP_EXTENSION}`);
};

/** @internal */
export const workerMapModule = (file: string, modules: readonly string[]): Option.Option<string> =>
  pipe(
    modules,
    Arr.filter((module: string) => file === module || Str.endsWith(`/${module}`)(file)),
    Option.liftPredicate((found: readonly string[]) => Arr.isReadonlyArrayNonEmpty(found)),
    Option.map(Arr.max(BY_LENGTH)),
    Option.map((module) => `${module}${MAP_EXTENSION}`),
  );
