import { attributeOf } from "@r_masseater/quinvaro";
import { Array as Arr, Effect, FileSystem, Option, Path, String as Str, pipe } from "effect";
import type { PlatformError } from "effect";

import type { BuildDirectories } from "#/build-files/index.ts";

import { elementsOf } from "./html-ast.ts";

/** @hime5 plover.prerender-paths.origin */
const ORIGIN = "http://plover.invalid";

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
  (html: string): readonly string[] =>
    pipe(
      elementsOf(html),
      Arr.map(attributeOf("href")),
      Arr.getSomes,
      Arr.map(pathnameOf),
      Arr.getSomes,
      Arr.filter(isPageLink(base)),
      Arr.dedupe,
    );

const decodedSegment = (segment: string): string =>
  pipe(
    Option.liftThrowable(decodeURIComponent)(segment),
    Option.filter((decoded) => !Str.includes("/")(decoded)),
    Option.getOrElse(() => segment),
  );

/** @internal */
export const decodedPath = (path: string): string =>
  pipe(Str.split("/")(path), Arr.map(decodedSegment), Arr.join("/"));

/** @internal */
export const requestedPath = (page: string): string => new URL(page, ORIGIN).pathname;

/** @internal */
export const fileOf = (base: string, page: string): string => {
  const relative = pipe(page, Str.slice(base.length), decodedPath);
  if (relative === "" || Str.endsWith("/")(relative)) {
    return `${relative}index.html`;
  }
  return `${relative}.html`;
};

/**
 * @hime5 plover.prerender-paths.prerender-target
 * @internal
 */
export interface PrerenderTarget extends BuildDirectories {
  readonly base: string;
}

/** @internal */
export const written = (
  target: PrerenderTarget,
  page: string,
  html: string,
): Effect.Effect<void, PlatformError.PlatformError, FileSystem.FileSystem | Path.Path> =>
  Effect.gen(function* write() {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const file = path.join(target.client, fileOf(target.base, page));
    yield* fs.makeDirectory(path.dirname(file), { recursive: true });
    yield* fs.writeFileString(file, html);
  });
