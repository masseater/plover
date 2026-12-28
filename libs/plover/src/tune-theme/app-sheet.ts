import { Array as Arr, Effect, FileSystem, Path, String as Str, pipe } from "effect";
import type { PlatformError } from "effect";
import { transform } from "lightningcss";

import { APP_FOLDER, APP_SHEET } from "./snapshot.ts";

/** @hime5 plover.tune-theme.css-suffix */
const CSS_SUFFIX = ".css";

/** @hime5 plover.tune-theme.html-suffix */
const HTML_SUFFIX = ".html";

/** @hime5 plover.tune-theme.client-folder */
const CLIENT_FOLDER = ["dist", "client"] as const;

/** @hime5 plover.tune-theme.kept-url-starts */
const KEPT_URL_STARTS = ["/", "#", "data:", "http:", "https:"] as const;

const isKept = (url: string): boolean =>
  pipe(
    KEPT_URL_STARTS,
    Arr.some((start) => pipe(url, Str.startsWith(start))),
  );

/** @hime5 plover.tune-theme.sheet-place */
interface SheetPlace {
  readonly path: Path.Path;
  readonly file: string;
  readonly base: string;
}

const sheetUrl = (place: SheetPlace, url: string): string => {
  if (pipe(url, Str.startsWith(place.base))) {
    return pipe(url, Str.slice(place.base.length));
  }
  if (isKept(url)) {
    return url;
  }
  return place.path.join(place.path.dirname(place.file), url);
};

const relativeSheet = (place: SheetPlace, code: string): string => {
  const encoded = new TextEncoder().encode(code);
  const { code: written } = transform({
    filename: place.file,
    code: encoded,
    errorRecovery: true,
    visitor: { Url: (url) => ({ ...url, url: sheetUrl(place, url.url) }) },
  });
  return new TextDecoder().decode(written);
};

const isPage = (file: string): boolean => pipe(file, Str.endsWith(HTML_SUFFIX));

/** @hime5 plover.tune-theme.built-client */
interface BuiltClient {
  readonly client: string;
  readonly files: readonly string[];
  readonly base: string;
}

const joinedSheet = (
  built: BuiltClient,
): Effect.Effect<string, PlatformError.PlatformError, FileSystem.FileSystem | Path.Path> =>
  Effect.gen(function* joined() {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const found = pipe(built.files, Arr.filter(Str.endsWith(CSS_SUFFIX)));
    const sheets = Arr.sort(found, Str.Order);
    const relative = (file: string): Effect.Effect<string, PlatformError.PlatformError> =>
      fs
        .readFileString(path.join(built.client, file))
        .pipe(Effect.map((code) => relativeSheet({ path, file, base: built.base }, code)));
    const texts = yield* Effect.all(pipe(sheets, Arr.map(relative)), { concurrency: "unbounded" });
    return Arr.join(texts, "\n");
  });

/** @internal */
export const copiedApp = (
  root: string,
  out: string,
  base: string,
): Effect.Effect<void, PlatformError.PlatformError, FileSystem.FileSystem | Path.Path> =>
  Effect.gen(function* copied() {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const client = path.join(root, ...CLIENT_FOLDER);
    const files = yield* fs.readDirectory(client, { recursive: true });
    const kept = pipe(
      files,
      Arr.filter((file) => !isPage(file)),
    );
    yield* Effect.forEach(
      kept,
      (file) =>
        Effect.gen(function* copiedFile() {
          const from = path.join(client, file);
          const info = yield* fs.stat(from);
          if (info.type !== "File") {
            return;
          }
          const to = path.join(out, APP_FOLDER, file);
          yield* fs.makeDirectory(path.dirname(to), { recursive: true });
          yield* fs.copyFile(from, to);
        }),
      { concurrency: "unbounded", discard: true },
    );
    const sheet = yield* joinedSheet({ client, files, base });
    yield* fs.writeFileString(path.join(out, APP_SHEET), sheet);
  });
