import {
  Array as Arr,
  Effect,
  HashMap,
  HashSet,
  Option,
  Schema,
  String as Str,
  pipe,
} from "effect";
import type { PlatformError, FileSystem, Path } from "effect";
import { Headers } from "effect/http";
import type { HttpClient, HttpClientResponse } from "effect/http";

import { Listing } from "#/model/index.ts";

import { audited, sampled } from "./audited-pages.ts";
import type { Audits, Sampled } from "./audited-pages.ts";
import { BuildError, checkReport } from "./build-error.ts";
import type { Check } from "./build-error.ts";
import { ogFonts, ogWritten } from "./og-images.ts";
import { PSEUDO_QUERY, pageProblems, untranslatedIn } from "./page-checks.ts";
import type { Checked } from "./page-checks.ts";
import { PRERENDER_LIST, linksOf, pagePath, written, writtenFile } from "./prerender-paths.ts";
import type { PrerenderTarget } from "./prerender-paths.ts";
import { running } from "./preview-site.ts";
import type { Site } from "./preview-site.ts";

/** @hime5 plover.page.check */
const PAGE_CHECK: Check = {
  invariantId: "plover/page",
  contract:
    "Every page plover renders passes WCAG 2.2 AA, shows only translated text and has a unique title and description.",
  fix: "Change the page the problem names as it says, then build again.",
};

/** @hime5 plover.prerender.ok */
const OK = 200;

/** @hime5 plover.prerender.missing */
const MISSING = 404;

/** @hime5 plover.prerender.html */
const HTML = "text/html";

/** @hime5 plover.prerender.answer */
type Answer = HttpClientResponse.HttpClientResponse;

/** @hime5 plover.prerender.failure */
type Failure = BuildError | PlatformError.PlatformError | Schema.SchemaError;

/** @hime5 plover.prerender.files */
type Files = FileSystem.FileSystem | Path.Path;

/** @hime5 plover.prerender.crawl */
interface Crawl {
  readonly queue: readonly string[];
  readonly seen: HashSet.HashSet<string>;
  readonly written: readonly string[];
  readonly checked: readonly Checked[];
  readonly audits: Audits;
}

const decodeListing = Schema.decodeUnknownEffect(Listing);

/** @hime5 plover.prerender.encoder */
const encoder = new TextEncoder();

/**
 * @hime5 plover.prerender.prerendered
 * @internal
 */
export interface Prerendered {
  readonly written: readonly string[];
  readonly page: Readonly<Record<string, string>>;
  readonly ledger: (typeof Listing.Type)["ledger"];
  readonly graph: unknown;
}

/** @hime5 plover.prerender.missing-probe */
const MISSING_PROBE = "plover-missing-page";

const fetched = (site: Site, path: string): Effect.Effect<Answer> =>
  site.client.get(path).pipe(Effect.orDie);

const isPage = (answer: Answer): boolean =>
  answer.status === OK &&
  pipe(Headers.get(answer.headers, "content-type"), Option.exists(Str.startsWith(HTML)));

const jsonOf = (answer: Answer): Effect.Effect<unknown> => answer.json.pipe(Effect.orDie);

const listingFrom = (site: Site, base: string): Effect.Effect<typeof Listing.Type, Failure> =>
  fetched(site, `${base}${PRERENDER_LIST}`).pipe(
    Effect.flatMap(jsonOf),
    Effect.flatMap(decodeListing),
    Effect.map((listing) => ({ ...listing, paths: pipe(listing.paths, Arr.map(pagePath(base))) })),
  );

const answeredOk = (page: string, answer: Answer): Effect.Effect<void, BuildError> => {
  if (answer.status === OK) {
    return Effect.void;
  }
  return answer.text.pipe(
    Effect.orDie,
    Effect.flatMap((body) =>
      Effect.fail(
        BuildError.make({
          message: `plover prerenders ${page}, which answers ${answer.status.toString()} instead of 200, so the site would ship without it. Fix what the page failed on:\n${body}`,
        }),
      ),
    ),
  );
};

const htmlOf = (site: Site, page: string): Effect.Effect<Option.Option<string>, Failure> =>
  Effect.gen(function* render() {
    const answer = yield* fetched(site, page);
    if (answer.status === MISSING) {
      return yield* BuildError.make({
        message: `plover prerenders ${page}, which answers 404. Fix the link or the route.`,
      });
    }
    yield* answeredOk(page, answer);
    if (isPage(answer)) {
      const html = yield* answer.text.pipe(Effect.orDie);
      yield* Effect.annotateCurrentSpan("plover.prerender.html_bytes", encoder.encode(html).length);
      return Option.some(html);
    }
    yield* answer.arrayBuffer.pipe(Effect.orDie);
    return Option.none();
  }).pipe(
    Effect.withSpan("plover.prerender", {
      attributes: { "url.path": page },
    }),
  );

/** @hime5 plover.prerender.missing-file */
const MISSING_FILE = "404.html";

/** @hime5 plover.split-build.prerender.missing */
interface Missing {
  readonly html: string;
  readonly checked: Checked;
}

const missingPage = (site: Site, base: string): Effect.Effect<Missing, BuildError> =>
  Effect.gen(function* missing() {
    const page = `${base}${MISSING_PROBE}`;
    const answer = yield* fetched(site, page);
    const html = yield* answer.text.pipe(Effect.orDie);
    const typed = pipe(
      Headers.get(answer.headers, "content-type"),
      Option.exists(Str.startsWith(HTML)),
    );
    if (answer.status !== MISSING || !typed) {
      return yield* BuildError.make({
        message: `plover renders ${page} to check the 404 page, and it answered ${answer.status.toString()} instead of the NotFound page with 404. Route "/*" to a NotFound page.`,
      });
    }
    return { html, checked: yield* audited(page, html) };
  });

const checkedPages = (
  checked: readonly Checked[],
  missing: Missing,
): Effect.Effect<void, BuildError> => {
  const problems = pageProblems([...checked, missing.checked]);
  if (Arr.isReadonlyArrayNonEmpty(problems)) {
    return Effect.fail(
      BuildError.make({ message: checkReport(PAGE_CHECK, "dist/client")(problems) }),
    );
  }
  return Effect.void;
};

const followed = (state: Crawl, { checked, audits }: Sampled, links: readonly string[]): Crawl => {
  const found = pipe(
    links,
    Arr.filter((link) => !HashSet.has(state.seen, link)),
  );
  return {
    queue: [...state.queue, ...found],
    seen: HashSet.union(state.seen, HashSet.fromIterable(found)),
    written: [...state.written, checked.page],
    checked: [...state.checked, checked],
    audits,
  };
};

/** @hime5 plover.prerender.output */
interface Output {
  readonly site: Site;
  readonly target: PrerenderTarget;
  readonly kept: boolean;
  readonly fonts: Option.Option<readonly string[]>;
}

const withPseudo =
  (site: Site, page: string) =>
  (found: Sampled): Effect.Effect<Sampled, Failure> =>
    htmlOf(site, `${page}${PSEUDO_QUERY}`).pipe(
      Effect.map(
        Option.match({
          onNone: () => found,
          onSome: (html) => ({
            ...found,
            checked: {
              ...found.checked,
              problems: [...found.checked.problems, ...untranslatedIn(page, html)],
            },
          }),
        }),
      ),
    );

const keptPage = (
  { target, kept: keeps, fonts }: Output,
  page: string,
  html: string,
): Effect.Effect<void, PlatformError.PlatformError, Files> => {
  if (!keeps) {
    return Effect.void;
  }
  return written(target, page, html).pipe(
    Effect.andThen(
      Option.match(fonts, {
        onNone: () => Effect.void,
        onSome: (found) => ogWritten(target, found)(page, html),
      }),
    ),
  );
};

const recorded =
  (output: Output, state: Crawl, page: string) =>
  (html: string): Effect.Effect<Crawl, Failure, Files> =>
    sampled(state.audits, page, html).pipe(
      Effect.flatMap(withPseudo(output.site, page)),
      Effect.map((found) => followed(state, found, linksOf(output.target.base)(html))),
      Effect.tap(() => keptPage(output, page, html)),
    );

const visit =
  (site: Site, output: Output) =>
  (state: Crawl, page: string): Effect.Effect<Crawl, Failure, Files> => {
    const next = Option.match({
      onNone: () => Effect.succeed(state),
      onSome: recorded(output, state, page),
    });
    return htmlOf(site, page).pipe(Effect.flatMap(next));
  };

const crawl =
  (site: Site, output: Output) =>
  (state: Crawl): Effect.Effect<Crawl, Failure, Files> =>
    Arr.match(state.queue, {
      onEmpty: () => Effect.succeed(state),
      onNonEmpty: ([page, ...rest]) =>
        visit(site, output)({ ...state, queue: rest }, page).pipe(
          Effect.flatMap(crawl(site, output)),
        ),
    });

/** @internal */
export type { PrerenderTarget } from "./prerender-paths.ts";

/** @internal */
export const prerender = (
  target: PrerenderTarget,
): Effect.Effect<
  Prerendered,
  BuildError | PlatformError.PlatformError | Schema.SchemaError,
  FileSystem.FileSystem | Path.Path | HttpClient.HttpClient
> =>
  Effect.scoped(
    Effect.gen(function* pages() {
      const site = yield* running(target);
      const { paths, page, published, guarded, ledger, graph } = yield* listingFrom(
        site,
        target.base,
      );
      const kept = !guarded;
      const fonts = yield* Effect.when(
        ogFonts,
        Effect.succeed(Arr.isReadonlyArrayNonEmpty(ledger.routes)),
      );
      const rendered = yield* crawl(site, { site, target, kept, fonts })({
        queue: paths,
        seen: HashSet.fromIterable(paths),
        written: [],
        checked: [],
        audits: HashMap.empty(),
      });
      const missing = yield* missingPage(site, target.base);
      yield* checkedPages(rendered.checked, missing);
      if (published) {
        yield* writtenFile(target, MISSING_FILE, missing.html);
      }
      return {
        written: pipe(
          rendered.written,
          Arr.filter(() => kept),
        ),
        page,
        ledger,
        graph,
      };
    }),
  );
