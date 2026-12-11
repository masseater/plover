import { Array as Arr, Effect, FileSystem, Option, Path, String as Str, pipe } from "effect";
import type { PlatformError } from "effect";
import { Window } from "happy-dom";

/** @hime5 plover.prerender-paths.origin */
const ORIGIN = "http://plover.invalid";

/** @hime5 plover.prerender-paths.window */
const window = new Window({ url: ORIGIN });

/**
 * @hime5 plover.prerender-paths.prerender-header
 * @internal
 */
export const PRERENDER_HEADER = "x-plover-prerender";

/**
 * @hime5 plover.prerender-paths.prerender-list
 * @internal
 */
export const PRERENDER_LIST = "_prerender";

/** @internal */
export const withoutTrailingSlash = (base: string): string => {
  if (Str.endsWith("/")(base)) {
    return Str.takeLeft(base.length - "/".length)(base);
  }
  return base;
};

/** @internal */
export const pagePath =
  (base: string) =>
  (path: string): string => {
    if (path === "/") {
      return base;
    }
    return `${withoutTrailingSlash(base)}${path}`;
  };

const hasNoExtension = (pathname: string): boolean =>
  pipe(
    Str.split(pathname, "/"),
    Arr.last,
    Option.filter((segment) => segment !== "" && segment !== ".."),
    Option.flatMap((segment) =>
      pipe(
        Str.lastIndexOf(".")(segment),
        Option.filter((index) => Str.isNonEmpty(Str.takeLeft(index)(segment))),
      ),
    ),
    Option.isNone,
  );

const isPageLink =
  (base: string) =>
  (href: string): boolean =>
    Str.startsWith(base)(href) && hasNoExtension(href) && !Str.startsWith(`${base}_`)(href);

const pathnameOf = (rawHref: string): Option.Option<string> => {
  if (!Str.startsWith("/")(rawHref) || !URL.canParse(rawHref, ORIGIN)) {
    return Option.none();
  }
  const url = new URL(rawHref, ORIGIN);
  if (url.origin === ORIGIN) {
    return Option.some(url.pathname);
  }
  return Option.none();
};

/** @internal */
export const linksOf =
  (base: string) =>
  (html: string): readonly string[] => {
    const document = new window.DOMParser().parseFromString(html, "text/html");
    return pipe(
      Arr.fromIterable(document.querySelectorAll("[href]")),
      Arr.map((element) => Option.fromNullishOr(element.getAttribute("href"))),
      Arr.getSomes,
      Arr.map(pathnameOf),
      Arr.getSomes,
      Arr.filter(isPageLink(base)),
      Arr.dedupe,
    );
  };

/** @internal */
export const fileOf = (base: string, page: string): string => {
  const relative = pipe(page, Str.slice(base.length));
  if (relative === "" || Str.endsWith("/")(relative)) {
    return `${relative}index.html`;
  }
  return `${relative}.html`;
};

/**
 * @hime5 plover.prerender-paths.prerender-target
 * @internal
 */
export interface PrerenderTarget {
  readonly root: string;
  readonly worker: string;
  readonly client: string;
  readonly base: string;
}

/** @internal */
export const writtenFile = (
  target: PrerenderTarget,
  name: string,
  html: string,
): Effect.Effect<void, PlatformError.PlatformError, FileSystem.FileSystem | Path.Path> =>
  Effect.gen(function* write() {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const file = path.join(target.client, name);
    yield* fs.makeDirectory(path.dirname(file), { recursive: true });
    yield* fs.writeFileString(file, html);
  });

/** @internal */
export const written = (
  target: PrerenderTarget,
  page: string,
  html: string,
): Effect.Effect<void, PlatformError.PlatformError, FileSystem.FileSystem | Path.Path> =>
  writtenFile(target, fileOf(target.base, page), html);
