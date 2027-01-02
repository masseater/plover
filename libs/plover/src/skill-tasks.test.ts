import { fileURLToPath } from "node:url";

import { layer } from "@effect/vitest";
import { run } from "@r_masseater/node-repo/process";
import {
  Array as Arr,
  Config,
  Effect,
  FileSystem,
  Option,
  Path,
  Predicate,
  Record as Rec,
  Schema,
  String as Str,
  pipe,
} from "effect";
import type { Layer, Scope } from "effect";
import { createBuilder } from "vite-plus";
import { expect } from "vite-plus/test";

import { nodeServices } from "#/node-files/index.ts";
import { isProbeSource, traceMapOf } from "#/sourcemaps.ts";
import manifest from "#package.json" with { type: "json" };

import {
  PART_OF_REMOVED_LOGIN,
  PUBLIC_PAGE,
  RENAMED_EXPORT,
  START_PLOVER_APP_REFERENCE,
  UNDECIDED_LOGIN,
  WITHOUT_ICON,
  WITHOUT_REASON,
  WITHOUT_VALUES,
} from "./skill-tasks.test.fixture.ts";
import type { Mistake } from "./skill-tasks.test.fixture.ts";

const taggedError = Schema.TaggedError;

class GradeError extends taggedError<GradeError, { readonly brand: unique symbol }>()(
  "GradeError",
  { message: Schema.String },
) {}

/** @hime5 plover.test.skill-tasks.package-root */
const PACKAGE_ROOT = fileURLToPath(new URL("../", import.meta.url));

/** @hime5 plover.test.skill-tasks.installed-packages */
const INSTALLED_PACKAGES = ["plover", "dorvelin", "tarnivel"] as const;

/** @hime5 plover.test.skill-tasks.published-code */
const PUBLISHED_CODE = "/@r_masseater/plover/dist/";

/** @hime5 plover.test.skill-tasks.without-own-code */
const WITHOUT_OWN_CODE: readonly string[] = [
  "implementations/index.mjs",
  "remotes/index.mjs",
  "serve-login/index.mjs",
  "site-config/index.mjs",
  "worker.mjs",
];

/** @hime5 plover.test.skill-tasks.kit-folder */
const KIT_FOLDER = "/effect/dist/ui/kit/";

/** @hime5 plover.test.skill-tasks.parts-of-every-page */
const PARTS_OF_EVERY_PAGE: readonly string[] = ["DirectionProvider.js", "Toaster.js"];

/** @hime5 plover.test.skill-tasks.late-chunk */
const LATE_CHUNK = "overlays-";

/** @hime5 plover.test.skill-tasks.declared-values */
const DECLARED_VALUES: readonly string[] = ["hello-plover", "https://example.com"];

/** @hime5 plover.test.skill-tasks.login-packages */
const LOGIN_PACKAGES: readonly string[] = [
  "better-auth",
  "better-call",
  "kysely",
  "@simplewebauthn",
  "login-auth",
];

const isLoginSource = (source: string): boolean =>
  pipe(
    LOGIN_PACKAGES,
    Arr.some((name) => Str.includes(name)(source)),
  );

type Services = Layer.Success<typeof nodeServices>;

/** @hime5 plover.test.skill-tasks.timeout */
const TIMEOUT = 180_000;

/** @hime5 plover.test.skill-tasks.candidate-variable */
const CANDIDATE_VARIABLE = "PLOVER_START_PLOVER_APP_CANDIDATE";

const failed = (message: string): GradeError => GradeError.make({ message });

const messageOfCause = (cause: unknown): string =>
  Option.match(Option.liftPredicate(cause, Predicate.isError), {
    onNone: () => String(cause),
    onSome: ({ message }) => message,
  });

const failedWith =
  (message: string) =>
  (cause: unknown): GradeError =>
    failed(`${message}: ${messageOfCause(cause)}`);

const mistaken = (
  files: Readonly<Record<string, string>>,
  mistake: Mistake,
): Readonly<Record<string, string>> =>
  pipe(
    files,
    Rec.filter((_text, file) => !Arr.contains(mistake.remove, file)),
    Rec.map((text, file) =>
      Option.match(Rec.get(mistake.replace, file), {
        onNone: () => text,
        onSome: ([from, to]) => Str.replace(from, to)(text),
      }),
    ),
  );

const installed = Effect.fn(function* installed(scope: string, name: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const target = path.join(scope, name);
  const tarball = path.join(target, "package.tgz");
  yield* fileSystem.makeDirectory(target, { recursive: true });
  yield* run("vp", ["pm", "pack", "--out", tarball], { cwd: path.join(PACKAGE_ROOT, "..", name) });
  yield* run("tar", ["-xzf", tarball, "-C", target, "--strip-components=1"]);
});

const namesIn = (section: Readonly<Record<string, unknown>>): readonly string[] =>
  Rec.keys(section);

const installedAlong = (): readonly string[] => {
  const packed = pipe(
    INSTALLED_PACKAGES,
    Arr.map((name) => `@r_masseater/${name}`),
  );
  return pipe(
    namesIn(manifest.dependencies),
    Arr.appendAll(namesIn(manifest.peerDependencies)),
    Arr.difference(namesIn(manifest.peerDependenciesMeta)),
    Arr.difference(packed),
  );
};

const linked = Effect.fn(function* linked(modules: string, name: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const target = path.join(modules, name);
  const directory = yield* fileSystem.realPath(path.join(PACKAGE_ROOT, "node_modules", name));
  yield* fileSystem.makeDirectory(path.dirname(target), { recursive: true });
  yield* fileSystem.symlink(directory, target);
});

const written = Effect.fn(
  function* written(files: Readonly<Record<string, string>>) {
    const fileSystem = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const root = yield* fileSystem.makeTempDirectoryScoped();
    yield* Effect.forEach(
      Rec.toEntries(files),
      ([file, text]) => {
        const target = path.join(root, file);
        return fileSystem
          .makeDirectory(path.dirname(target), { recursive: true })
          .pipe(Effect.andThen(fileSystem.writeFileString(target, text)));
      },
      { concurrency: 1, discard: true },
    );
    const modules = path.join(root, "node_modules");
    const scope = path.join(modules, "@r_masseater");
    yield* Effect.forEach(INSTALLED_PACKAGES, (installing) => installed(scope, installing), {
      concurrency: 1,
      discard: true,
    });
    yield* Effect.forEach(installedAlong(), (name) => linked(modules, name), {
      concurrency: 1,
      discard: true,
    });
    yield* fileSystem.symlink(
      path.join(PACKAGE_ROOT, "../../node_modules/@r_masseater/msch"),
      path.join(scope, "msch"),
    );
    return root;
  },
  Effect.mapError(failedWith("could not write the app")),
);

const built = (root: string): Effect.Effect<void, GradeError, FileSystem.FileSystem | Path.Path> =>
  Effect.tryPromise({
    try: () => createBuilder({ root, mode: "production", logLevel: "silent" }),
    catch: failedWith("could not create the builder"),
  }).pipe(
    Effect.flatMap((builder) =>
      Effect.tryPromise({
        try: () => builder.buildApp(),
        catch: failedWith("the build failed"),
      }),
    ),
    Effect.andThen(
      Effect.gen(function* generated() {
        const fileSystem = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const files = [
          path.join(root, "dist", "ssr", "index.js"),
          path.join(root, "src", "generated", "plover.ts"),
        ];
        yield* Effect.forEach(
          files,
          (file) =>
            fileSystem.readFileString(file).pipe(
              Effect.filterOrFail(Str.isNonEmpty, () => failed(`${file} is empty`)),
              Effect.mapError(failedWith(`${file} is missing`)),
            ),
          { concurrency: 1, discard: true },
        );
      }),
    ),
  );

const messageOf = <Requirements>(
  graded: Effect.Effect<void, GradeError, Requirements>,
): Effect.Effect<string, never, Requirements> =>
  graded.pipe(
    Effect.as("the wrong solution passed"),
    Effect.catchTag("GradeError", ({ message }) => Effect.succeed(message)),
  );

const gradeFiles = (
  files: Readonly<Record<string, string>>,
): Effect.Effect<void, GradeError, Services | Scope.Scope> =>
  written(files).pipe(Effect.flatMap(built));

const isMap = Str.endsWith(".map");

const isMapOfEveryPage = Predicate.and(isMap, Predicate.not(Str.includes(LATE_CHUNK)));

const tracedSources = Effect.fn(function* tracedSources(
  output: string,
  isRead: Predicate.Predicate<string> = isMap,
) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const files = yield* fileSystem.readDirectory(output, { recursive: true });
  const maps = pipe(files, Arr.filter(isRead));
  const texts = yield* Effect.forEach(
    maps,
    (file) => fileSystem.readFileString(path.join(output, file)),
    { concurrency: 1 },
  );
  return pipe(
    texts,
    Arr.flatMap((text) => traceMapOf(text).sources),
    Arr.map(String),
  );
});

/** @hime5 plover.test.skill-tasks.candidate */
const candidate = Config.option(Config.String(CANDIDATE_VARIABLE)).pipe(
  Effect.orElseSucceed(() => Option.none<string>()),
);

layer(nodeServices)("skill task: start-plover-app", (it) => {
  it.effect(
    "accepts the app of the use case",
    () => gradeFiles(START_PLOVER_APP_REFERENCE),
    TIMEOUT,
  );

  it.effect(
    `grades the app in ${CANDIDATE_VARIABLE}`,
    () =>
      candidate.pipe(Effect.flatMap(Option.match({ onNone: () => Effect.void, onSome: built }))),
    TIMEOUT,
  );

  it.effect(
    "rejects an app without src/icon.svg",
    () =>
      Effect.gen(function* withoutIcon() {
        const message = yield* messageOf(
          gradeFiles(mistaken(START_PLOVER_APP_REFERENCE, WITHOUT_ICON)),
        );

        expect(message).toContain("src/icon.svg");
      }),
    TIMEOUT,
  );

  it.effect(
    "rejects an app that exports App instead of app",
    () =>
      Effect.gen(function* renamedExport() {
        const message = yield* messageOf(
          gradeFiles(mistaken(START_PLOVER_APP_REFERENCE, RENAMED_EXPORT)),
        );

        expect(message).toContain('"app" is not exported');
      }),
    TIMEOUT,
  );
});

const textIn = Effect.fn(function* textIn(directory: string, extension: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const files = yield* fileSystem.readDirectory(directory, { recursive: true });
  const read = pipe(files, Arr.filter(Str.endsWith(extension)));
  const texts = yield* Effect.forEach(
    read,
    (file) => fileSystem.readFileString(path.join(directory, file)),
    { concurrency: 1 },
  );
  return Arr.join(texts, "\n");
});

const lacksValues = (text: string): boolean =>
  pipe(
    DECLARED_VALUES,
    Arr.some((value) => !Str.includes(value)(text)),
  );

layer(nodeServices)("the values an app gives plover() in vite.config.ts", (it) => {
  it.effect(
    "are the same in the Worker, the browser, the prerendered page and the types",
    () =>
      Effect.gen(function* everywhere() {
        const path = yield* Path.Path;
        const root = yield* written(mistaken(START_PLOVER_APP_REFERENCE, PUBLIC_PAGE));
        yield* built(root);
        const worker = yield* textIn(path.join(root, "dist", "ssr"), ".js");
        const browser = yield* textIn(path.join(root, "dist", "client"), ".js");
        const page = yield* textIn(path.join(root, "dist", "client"), ".html");
        const types = yield* textIn(path.join(root, "node_modules", ".plover"), ".d.ts");

        const lacking = pipe({ worker, browser, page, types }, Rec.filter(lacksValues));

        expect(Rec.keys(lacking)).toStrictEqual([]);
      }),
    TIMEOUT,
  );

  it.effect(
    "fail the build when an app with pages leaves them out",
    () =>
      Effect.gen(function* leftOut() {
        const message = yield* messageOf(
          gradeFiles(mistaken(START_PLOVER_APP_REFERENCE, WITHOUT_VALUES)),
        );

        expect(message).toContain("[plover/site-config/missing]");
      }),
    TIMEOUT,
  );
});

layer(nodeServices)("login, which an app opts out of", (it) => {
  it.effect(
    "leaves none of its code in the Worker, and its reason in the graph",
    () =>
      Effect.gen(function* removed() {
        const fileSystem = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const root = yield* written(START_PLOVER_APP_REFERENCE);
        yield* built(root);
        const sources = yield* tracedSources(path.join(root, "dist"));
        const graph = yield* fileSystem.readFileString(
          path.join(root, "dist", "plover-graph.json"),
        );

        const left = pipe(sources, Arr.filter(isLoginSource));

        expect(left).toStrictEqual([]);
        expect(graph).toContain('"optOut":{"login":"Cloudflare Access guards it"}');
      }),
    TIMEOUT,
  );

  it.effect(
    "stops the build when the app neither uses it nor gives a reason, or still uses a part of it",
    () =>
      Effect.gen(function* stopped() {
        const messages = yield* Effect.forEach(
          [UNDECIDED_LOGIN, WITHOUT_REASON, PART_OF_REMOVED_LOGIN],
          (mistake) => messageOf(gradeFiles(mistaken(START_PLOVER_APP_REFERENCE, mistake))),
          { concurrency: 1 },
        );

        expect(messages).toStrictEqual([
          expect.stringContaining("[plover/login/undecided]"),
          expect.stringContaining("[plover/opt-out/reason]"),
          expect.stringContaining("home-page.ts [plover/login/opted-out]"),
        ]);
      }),
    TIMEOUT,
  );
});

layer(nodeServices)("an app that installs plover from npm", (it) => {
  it.effect(
    "gets the image its public page is shared with, without installing a font for it",
    () =>
      Effect.gen(function* shared() {
        const fileSystem = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const root = yield* written(mistaken(START_PLOVER_APP_REFERENCE, PUBLIC_PAGE));
        yield* built(root);
        const drawn = yield* fileSystem.exists(
          path.join(root, "dist", "client", "_og", "index.png"),
        );

        expect(drawn).toBe(true);
      }),
    TIMEOUT,
  );

  it.effect(
    "traces plover's code back to plover's sources, so worker-logs tells the errors of the probe from the app's",
    () =>
      Effect.gen(function* traced() {
        const path = yield* Path.Path;
        const root = yield* written(START_PLOVER_APP_REFERENCE);
        yield* built(root);
        const sources = yield* tracedSources(path.join(root, "dist"));

        const published = Arr.sort(
          pipe(
            sources,
            Arr.flatMap((source) => Arr.tailNonEmpty(Str.split(source, PUBLISHED_CODE))),
            Arr.dedupe,
          ),
          Str.Order,
        );
        const probes = pipe(
          sources,
          Arr.filter(isProbeSource),
          Arr.map((source) => Str.includes("plover-worker")(source)),
        );

        expect(published).toStrictEqual(WITHOUT_OWN_CODE);
        expect(new Set(probes)).toStrictEqual(new Set([true, false]));
      }),
    TIMEOUT,
  );
});

layer(nodeServices)("the pages of an app that installs plover from npm", (it) => {
  it.effect(
    "load only the parts they use",
    () =>
      Effect.gen(function* used() {
        const path = yield* Path.Path;
        const root = yield* written(START_PLOVER_APP_REFERENCE);
        yield* built(root);
        const maps = path.join(root, "dist", "sourcemaps", "client");
        const sources = yield* tracedSources(maps, isMapOfEveryPage);

        const parts = Arr.sort(
          pipe(
            sources,
            Arr.flatMap((source) => Arr.tailNonEmpty(Str.split(source, KIT_FOLDER))),
            Arr.filter((part) => !Str.includes("/")(part)),
            Arr.dedupe,
          ),
          Str.Order,
        );

        expect(parts).toStrictEqual(PARTS_OF_EVERY_PAGE);
      }),
    TIMEOUT,
  );
});
