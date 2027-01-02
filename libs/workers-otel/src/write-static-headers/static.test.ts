import { differs, oracleProperty, pass } from "@tanstack/oracles";
import type { Observation, Verdict } from "@tanstack/oracles";
import { Array as Arr, Effect, Exit, String as Str, pipe } from "effect";
import { integer, record, string } from "fast-check";

import { headerLines } from "#/policy/index.ts";

import { headersFileFor, inlineScriptHashes, inlineStyleHashes, pageSlug } from "./static.ts";
import type { PageHeaders } from "./static.ts";

/** @hime5 workers-otel.test.static.runs */
const RUNS = 100;

/** @hime5 workers-otel.test.static.single-unit */
const SINGLE_UNIT = 1;

/** @hime5 workers-otel.test.static.no-entries */
const NO_ENTRIES = 0;

/** @hime5 workers-otel.test.static.count-start */
const COUNT_START = 1;

/** @hime5 workers-otel.test.static.fixed-seeds */
const FIXED_SEEDS: readonly number[] = [SINGLE_UNIT];

/** @hime5 workers-otel.test.static.most-pages */
const MOST_PAGES = 98;

/** @hime5 workers-otel.test.static.authority */
const AUTHORITY =
  "libs/workers-otel/src/write-static-headers/static.ts and masseater/masseater.dev#2281 Section 4";

/** @hime5 workers-otel.test.static.field-check */
interface FieldCheck {
  readonly observations: readonly Observation[];
  readonly checkpoint: string;
  readonly law: string;
  readonly expected: unknown;
}

/** @hime5 workers-otel.test.static.case-arb */
const caseArb = record({
  pageCount: integer({ min: 0, max: 100 }),
  scriptBody: string({ minLength: 1, maxLength: 24 }),
  styleBody: string({ minLength: 1, maxLength: 24 }),
});

const observedAt = (observations: readonly Observation[], checkpoint: string): unknown => {
  for (const entry of observations) {
    if (entry.checkpoint === checkpoint) {
      return entry.value;
    }
  }
  return { missingCheckpoint: checkpoint };
};

const checkField = ({ observations, checkpoint, law, expected }: FieldCheck): Verdict =>
  differs(checkpoint, law, observedAt(observations, checkpoint), expected) ?? pass;

const pagesOf = (count: number): readonly PageHeaders[] => {
  if (count === NO_ENTRIES) {
    return [];
  }
  return pipe(
    Arr.range(COUNT_START, count),
    Arr.map((index) => ({
      path: `/page/${index}/`,
      headers: { "Content-Security-Policy": `sha256-${index}` },
    })),
  );
};

oracleProperty({
  id: "workers-otel.write-static-headers.static-helpers",
  owns: [
    "src/policy/headers-file.ts#headerLines",
    "src/write-static-headers/static.ts#headersFileFor",
    "src/write-static-headers/static.ts#inlineScriptHashes",
    "src/write-static-headers/static.ts#inlineStyleHashes",
    "src/write-static-headers/static.ts#pageSlug",
  ],
  law: {
    statement:
      "headerLines indents headers by 2 spaces, headersFileFor enforces Cloudflare's 100-rule limit (max 98 page rules with 2 global rules), inline hash extractors hash inline tags, and pageSlug strips index.html.",
    authority: AUTHORITY,
    limits: "Static site HTML snippets and Cloudflare Pages _headers rule limits.",
  },
  histories: {
    arbitrary: caseArb,
    runs: RUNS,
    fixedSeeds: FIXED_SEEDS,
  },
  model: ({ pageCount }) => ({
    indented: ["  X-Frame-Options: DENY"],
    accepted: pageCount <= MOST_PAGES,
    scriptHashCount: SINGLE_UNIT,
    styleHashCount: SINGLE_UNIT,
    slug: "work/",
  }),
  driver: ({ pageCount, scriptBody, styleBody }, observe) =>
    Effect.gen(function* checkStatic() {
      const indented = headerLines({ "X-Frame-Options": "DENY" });
      const render = headersFileFor(["/assets/*"]);
      const exit = yield* Effect.exit(
        Effect.try({
          try: () =>
            render({
              documentHeaders: { "Content-Security-Policy": "default-src 'self'" },
              pages: pagesOf(pageCount),
            }),
          catch: () => "too-many-rules",
        }),
      );
      const html = `<script>${scriptBody}</script><style>${styleBody}</style>`;
      const scriptHashes = yield* inlineScriptHashes(html);
      const styleHashes = yield* inlineStyleHashes(html);
      const slug = pageSlug("work/index.html");
      const accepted = Exit.isSuccess(exit) && Str.endsWith("\n")(exit.value);
      observe("summary", {
        indented,
        accepted,
        scriptHashCount: scriptHashes.length,
        styleHashCount: styleHashes.length,
        slug,
      });
    }).pipe(Effect.runPromise),
  check: (_plan, observations, expected) =>
    checkField({
      observations,
      checkpoint: "summary",
      law: "static headers helpers satisfy formatting, hashing, and rule-limit laws",
      expected,
    }),
});

/** @hime5 workers-otel.test.static.checkpoint */
const CHECKPOINT = "written";

/** @hime5 workers-otel.test.static.known-hash */
interface KnownHash {
  readonly body: string;
  readonly hash: string;
}

/** @hime5 workers-otel.test.static.known-hashes */
const KNOWN_HASHES: readonly KnownHash[] = [
  { body: "alert(1)", hash: "'sha256-bhHHL3z2vDgxUt0W3dWQOrprscmda2Y5pLsLg4GF+pI='" },
  { body: "a{}", hash: "'sha256-X1RutGBrXCt9KkSaXMK7tHftWiRscFHOhxsS8tv8hBk='" },
];

oracleProperty({
  id: "workers-otel.write-static-headers.known-hashes",
  owns: [
    "src/write-static-headers/static.ts#inlineScriptHashes",
    "src/write-static-headers/static.ts#inlineStyleHashes",
  ],
  law: {
    statement: "An inline script or style is hashed with SHA-256 over its exact text.",
    authority: "Content Security Policy Level 3, hash-source; the hashes come from openssl dgst.",
    limits: "Two short texts, each as a script and as a style.",
  },
  histories: { enumerated: KNOWN_HASHES },
  model: ({ hash }) => ({ scripts: [hash], styles: [hash] }),
  driver: ({ body }, observe) =>
    Effect.gen(function* hashes() {
      const scripts = yield* inlineScriptHashes(`<script>${body}</script>`);
      const styles = yield* inlineStyleHashes(`<style>${body}</style>`);
      observe(CHECKPOINT, { scripts, styles });
    }).pipe(Effect.runPromise),
  check: (_plan, observations, expected) =>
    differs(CHECKPOINT, "the known hash", observedAt(observations, CHECKPOINT), expected) ?? pass,
});

oracleProperty({
  id: "workers-otel.write-static-headers.document-headers",
  owns: ["src/write-static-headers/static.ts#headersFileFor"],
  law: {
    statement: "A document header replaces the security header of the same name.",
    authority: "Cloudflare joins the values of a header that one rule names twice.",
    limits: "One header that the security headers set too.",
  },
  histories: { enumerated: ["credentialless", "unsafe-none"] },
  model: (policy) => [`  Cross-Origin-Embedder-Policy: ${policy}`],
  driver: (policy, observe) => {
    const file = headersFileFor([])({
      documentHeaders: { "Cross-Origin-Embedder-Policy": policy },
      pages: [],
    });
    const isPolicy = Str.includes("Embedder");
    observe(CHECKPOINT, pipe(file, Str.split("\n"), Arr.filter(isPolicy)));
  },
  check: (_plan, observations, expected) =>
    differs(CHECKPOINT, "one value", observedAt(observations, CHECKPOINT), expected) ?? pass,
});
