import cloudflare from "@alchemy.run/cloudflare-runtime/vite";
import {
  Array as Arr,
  Effect,
  HashMap,
  HashSet,
  Option,
  Path,
  Schema,
  String as Str,
  pipe,
} from "effect";
import type { PlatformError, Scope, FileSystem } from "effect";
import { Headers, HttpClient, HttpClientRequest } from "effect/http";
import type { HttpClientResponse } from "effect/http";
import { preview } from "vite-plus";
import type { PreviewServer } from "vite-plus";

import { toolingCompatibility } from "#/compatibility.ts";
import { Listing } from "#/model/index.ts";

import { audited, sampled } from "./audited-pages.ts";
import type { Audits, Sampled } from "./audited-pages.ts";
import { BuildError } from "./build-error.ts";
import { PSEUDO_QUERY, pageProblems, untranslatedIn } from "./page-checks.ts";
import type { Checked } from "./page-checks.ts";
import {
  PRERENDER_HEADER,
  PRERENDER_LIST,
  linksOf,
  pagePath,
  written,
  writtenFile,
} from "./prerender-paths.ts";
import type { PrerenderTarget } from "./prerender-paths.ts";

/** @hime5 plover.prerender.ok */
const OK = 200;

/** @hime5 plover.prerender.missing */
const MISSING = 404;

/** @hime5 plover.prerender.html */
const HTML = "text/html";

/** @hime5 plover.prerender.loopback */
const LOOPBACK = "127.0.0.1";

/** @hime5 plover.prerender.any-port */
const ANY_PORT = 0;

/** @hime5 plover.prerender.name */
const NAME = "plover-prerender";

/** @hime5 plover.prerender.answer */
type Answer = HttpClientResponse.HttpClientResponse;

/** @hime5 plover.prerender.failure */
type Failure = BuildError | PlatformError.PlatformError | Schema.SchemaError;

/** @hime5 plover.prerender.files */
type Files = FileSystem.FileSystem | Path.Path;

/** @hime5 plover.prerender.site */
interface Site {
  readonly client: HttpClient.HttpClient;
}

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
}

/** @hime5 plover.prerender.missing-probe */
const MISSING_PROBE = "plover-missing-page";

const started = (target: PrerenderTarget, path: Path.Path): Promise<PreviewServer> =>
  preview({
    configFile: false,
    root: target.root,
    base: target.base,
    logLevel: "warn",
    environments: {
      ssr: {
        build: {
          outDir: path.dirname(target.worker),
          rolldownOptions: { input: { [path.parse(target.worker).name]: target.worker } },
        },
      },
      client: { build: { outDir: target.client } },
    },
    plugins: [
      cloudflare({
        compatibilityDate: toolingCompatibility.date,
        compatibilityFlags: [...toolingCompatibility.flags],
        worker: { name: NAME, bindings: [], assets: { runWorkerFirst: true } },
      }),
    ],
    preview: { host: LOOPBACK, port: ANY_PORT, strictPort: false, open: false },
  });

const originOf = (server: PreviewServer): Effect.Effect<string, BuildError> =>
  pipe(
    Option.fromNullishOr(server.resolvedUrls),
    Option.flatMap((urls) => Arr.head(urls.local)),
    Option.map((url) => new URL(url).origin),
    Effect.fromOption,
    Effect.mapError(() =>
      BuildError.make({ message: "plover could not start the Worker to prerender pages." }),
    ),
  );

const running = (
  target: PrerenderTarget,
): Effect.Effect<Site, BuildError, Path.Path | Scope.Scope | HttpClient.HttpClient> =>
  Effect.gen(function* run() {
    const path = yield* Path.Path;
    const server = yield* Effect.acquireRelease(
      Effect.promise(() => started(target, path)),
      (opened) => Effect.promise(() => opened.close()),
    );
    const origin = yield* originOf(server);
    const client = yield* HttpClient.HttpClient;
    return {
      client: client.pipe(
        HttpClient.mapRequest(HttpClientRequest.prependUrl(origin)),
        HttpClient.mapRequest(HttpClientRequest.setHeader(PRERENDER_HEADER, "1")),
      ),
    };
  });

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
    Effect.map(({ paths, page, published, guarded }) => ({
      paths: pipe(paths, Arr.map(pagePath(base))),
      page,
      published,
      guarded,
    })),
  );

const htmlOf = (site: Site, page: string): Effect.Effect<Option.Option<string>, Failure> =>
  Effect.gen(function* render() {
    const answer = yield* fetched(site, page);
    if (answer.status === MISSING) {
      return yield* BuildError.make({
        message: `plover prerenders ${page}, which answers 404. Fix the link or the route.`,
      });
    }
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
    return Effect.fail(BuildError.make({ message: Arr.join(problems, "\n") }));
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

const recorded =
  ({ site, target, kept }: Output, state: Crawl, page: string) =>
  (html: string): Effect.Effect<Crawl, Failure, Files> =>
    sampled(state.audits, page, html).pipe(
      Effect.flatMap(withPseudo(site, page)),
      Effect.map((found) => followed(state, found, linksOf(target.base)(html))),
      Effect.tap(() => written(target, page, html).pipe(Effect.when(Effect.succeed(kept)))),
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
      const { paths, page, published, guarded } = yield* listingFrom(site, target.base);
      const kept = !guarded;
      const rendered = yield* crawl(site, { site, target, kept })({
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
      };
    }),
  );
