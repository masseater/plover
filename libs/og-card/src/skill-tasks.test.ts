import { pathToFileURL } from "node:url";

import { layer } from "@effect/vitest";
import { Array as Arr, Config, Effect, Layer, Option, Predicate, Schema, pipe } from "effect";
import { expect } from "vite-plus/test";

import { ogImageTags } from "#/preview-image/index.ts";

import { ORIGIN_ONLY, REFERENCE, TRAILING_SLASH } from "./skill-tasks.test.fixture.ts";

/** @hime5 og-card.test.skill-tasks.tags */
type Tags = readonly Readonly<{ attrs: Readonly<Record<string, string>> }>[];

const taggedError = Schema.TaggedError;

class GradeError extends taggedError<GradeError, { readonly brand: unique symbol }>()(
  "GradeError",
  { message: Schema.String },
) {}

/** @hime5 og-card.test.skill-tasks.candidate-variable */
const CANDIDATE_VARIABLE = "OG_CARD_ADD_LINK_PREVIEW_CANDIDATE";

/** @hime5 og-card.test.skill-tasks.export-name */
const EXPORT_NAME = "tags";

/** @hime5 og-card.test.skill-tasks.expected */
const EXPECTED = {
  image: "https://example.com/notes/og.png",
  type: "image/png",
  width: "1200",
  height: "630",
  alt: "Notes",
} as const;

const failed = (message: string): GradeError => GradeError.make({ message });

const contentOf = (tags: Tags, key: string): Option.Option<string> =>
  pipe(
    tags,
    Arr.findFirst(({ attrs }) => attrs["property"] === key),
    Option.flatMap(({ attrs }) => Option.fromNullishOr(attrs["content"])),
  );

const expectContent = (
  tags: Tags,
  key: string,
  expected: string,
): Effect.Effect<void, GradeError> =>
  Effect.filterOrFail(
    Effect.succeed(contentOf(tags, key)),
    Option.exists((content) => content === expected),
    (content) =>
      failed(
        `expected ${key} to be ${expected}, got ${Option.getOrElse(content, () => "nothing")}`,
      ),
  ).pipe(Effect.asVoid);

const gradeTags = (tags: Tags): Effect.Effect<void, GradeError> =>
  Effect.all(
    [
      expectContent(tags, "og:image", EXPECTED.image),
      expectContent(tags, "og:image:type", EXPECTED.type),
      expectContent(tags, "og:image:width", EXPECTED.width),
      expectContent(tags, "og:image:height", EXPECTED.height),
      expectContent(tags, "og:image:alt", EXPECTED.alt),
    ],
    { discard: true, concurrency: 1 },
  );

const tagsOf = (image: Readonly<{ siteUrl: string; alt: string }>): Tags => ogImageTags(image);

const messageOf = (graded: Effect.Effect<void, GradeError>): Effect.Effect<string> =>
  graded.pipe(
    Effect.as("the wrong solution passed"),
    Effect.catchTag("GradeError", ({ message }) => Effect.succeed(message)),
  );

const isTags = (value: unknown): value is Tags => Arr.isArray(value);

const loaded = (file: string): Effect.Effect<Tags, GradeError> =>
  Effect.tryPromise({
    try: (): Promise<unknown> => import(pathToFileURL(file).href),
    catch: (cause) => failed(`could not import ${file}: ${String(cause)}`),
  }).pipe(
    Effect.filterOrFail(
      (module): module is Readonly<Record<string, unknown>> =>
        Predicate.hasProperty(module, EXPORT_NAME),
      () => failed(`${file} must export ${EXPORT_NAME}`),
    ),
    Effect.map((module) => module[EXPORT_NAME]),
    Effect.filterOrFail(isTags, () => failed(`${file} must export tags as a list of meta tags`)),
  );

/** @hime5 og-card.test.skill-tasks.candidate */
const candidate = Config.option(Config.String(CANDIDATE_VARIABLE)).pipe(
  Effect.orElseSucceed(() => Option.none<string>()),
);

layer(Layer.empty, { excludeTestServices: true })("skill task: add-link-preview", (it) => {
  it.effect("accepts ogImageTags with the site URL and its path", () =>
    gradeTags(tagsOf(REFERENCE)),
  );

  it.effect(`grades the module in ${CANDIDATE_VARIABLE}`, () =>
    candidate.pipe(
      Effect.flatMap(
        Option.match({
          onNone: () => Effect.void,
          onSome: (file) => loaded(file).pipe(Effect.flatMap(gradeTags)),
        }),
      ),
    ),
  );

  it.effect("rejects a site URL that ends with a slash", () =>
    Effect.gen(function* trailingSlash() {
      const message = yield* messageOf(gradeTags(tagsOf(TRAILING_SLASH)));

      expect(message).toBe(
        "expected og:image to be https://example.com/notes/og.png, got https://example.com/notes//og.png",
      );
    }),
  );

  it.effect("rejects a site URL without the path of the site", () =>
    Effect.gen(function* originOnly() {
      const message = yield* messageOf(gradeTags(tagsOf(ORIGIN_ONLY)));

      expect(message).toBe(
        "expected og:image to be https://example.com/notes/og.png, got https://example.com/og.png",
      );
    }),
  );
});
