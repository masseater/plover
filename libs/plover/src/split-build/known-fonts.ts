import { knownFaces } from "@r_masseater/plover-theme/index.ts";
import type { KnownFace } from "@r_masseater/plover-theme/index.ts";
import {
  Array as Arr,
  Effect,
  FileSystem,
  Option,
  Path,
  String as Str,
  Function as Fn,
  pipe,
} from "effect";
import type { HashSet, PlatformError } from "effect";

import { appTheme } from "./app-theme.ts";
import { BuildError } from "./build-error.ts";
import { fontReport } from "./font-faces.ts";
import { settingsOf } from "./font-settings.ts";
import { UNNAMED_SHEET, sheetNameOf, sheetOf } from "./known-sheet.ts";
import type { KnownFile } from "./known-sheet.ts";
import { subsetsOf } from "./known-subsets.ts";
import { charactersOf, textsInHtml, textsInScript } from "./known-text.ts";
import { textFilesIn } from "./text-files.ts";
import type { TextFile } from "./text-files.ts";

/** @hime5 plover.known-fonts.files */
type Files = FileSystem.FileSystem | Path.Path;

/** @hime5 plover.known-fonts.failure */
type Failure = BuildError | PlatformError.PlatformError;

/** @hime5 plover.known-fonts.font-output */
interface FontOutput {
  readonly root: string;
  readonly client: string;
  readonly worker: string;
  readonly screens: readonly string[];
}

const textsOf = ({ text }: TextFile): string => text;

const knownCharacters = ({
  client,
  screens,
}: FontOutput): Effect.Effect<HashSet.HashSet<number>, PlatformError.PlatformError, Files> =>
  Effect.gen(function* characters() {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const pages = yield* textFilesIn(client, ".html");
    const written = yield* Effect.forEach(
      screens,
      (file) => fs.readFileString(path.join(client, file)).pipe(Effect.flatMap(textsInScript)),
      { concurrency: "unbounded" },
    );
    const shown = pipe(
      pages,
      Arr.flatMap(({ text }) => textsInHtml(text)),
    );
    return charactersOf([...shown, ...Arr.flatten(written)]);
  });

const sheetLinked = (
  output: FontOutput,
  name: string,
): Effect.Effect<void, PlatformError.PlatformError, Files> =>
  Effect.gen(function* linked() {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const pages = yield* textFilesIn(output.client, ".html");
    const scripts = yield* textFilesIn(path.dirname(output.worker), ".js");
    yield* Effect.forEach(
      pipe(
        [...pages, ...scripts],
        Arr.filter(({ text }) => Str.includes(UNNAMED_SHEET)(text)),
      ),
      ({ file, text }) => fs.writeFileString(file, Str.replaceAll(UNNAMED_SHEET, name)(text)),
      { concurrency: "unbounded", discard: true },
    );
  });

const checkedSheet = (
  sheet: string,
  styles: readonly TextFile[],
): Effect.Effect<void, BuildError> =>
  Option.match(fontReport([{ file: "known-fonts.css", text: sheet }, ...styles]), {
    onNone: () => Effect.void,
    onSome: (message) => Effect.fail(BuildError.make({ message })),
  });

const filesWritten = (
  output: FontOutput,
  files: readonly KnownFile[],
  sheet: string,
): Effect.Effect<void, PlatformError.PlatformError, Files> =>
  Effect.gen(function* written() {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const name = yield* sheetNameOf(sheet);
    const sheetFile = path.join(output.client, name);
    const assets = path.dirname(sheetFile);
    yield* Effect.forEach(files, ({ file, font }) => fs.writeFile(path.join(assets, file), font), {
      concurrency: "unbounded",
      discard: true,
    });
    yield* fs.writeFileString(sheetFile, sheet);
    yield* sheetLinked(output, name);
  });

const facesWritten = (
  output: FontOutput,
  faces: readonly KnownFace[],
): Effect.Effect<void, Failure, Files> =>
  Effect.gen(function* write() {
    const styles = yield* textFilesIn(output.client, ".css");
    const settings = settingsOf(pipe(styles, Arr.map(textsOf)));
    const characters = yield* knownCharacters(output);
    const { root } = output;
    const subsets = subsetsOf({ root, settings, characters });
    const made = yield* Effect.forEach(faces, (face) => subsets(face), { concurrency: 1 });
    const files = Arr.flatten(made);
    const sheet = sheetOf(files);
    yield* checkedSheet(sheet, styles);
    yield* filesWritten(output, files, sheet);
  });

/** @internal */
export const unnamedSheets = (
  root: string,
): Effect.Effect<readonly string[], BuildError, Path.Path> =>
  appTheme(root, Fn.constVoid).pipe(
    Effect.map((theme) =>
      pipe(
        [UNNAMED_SHEET],
        Arr.filter(() => Arr.isReadonlyArrayNonEmpty(knownFaces(theme))),
      ),
    ),
  );

/** @internal */
export const knownFontsWritten = (output: FontOutput): Effect.Effect<void, Failure, Files> =>
  appTheme(output.root, Fn.constVoid).pipe(
    Effect.map(knownFaces),
    Effect.flatMap((faces) => {
      if (Arr.isReadonlyArrayNonEmpty(faces)) {
        return facesWritten(output, faces);
      }
      return Effect.void;
    }),
    Effect.withSpan("plover.known-fonts"),
  );
