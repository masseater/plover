import cloudflare from "@alchemy.run/cloudflare-runtime/vite";
import {
  Array as Arr,
  Effect,
  FileSystem,
  HashSet,
  Option,
  Path,
  Schema,
  String as Str,
  pipe,
} from "effect";
import type { PlatformError, Scope } from "effect";
import { Headers, HttpClient, HttpClientRequest } from "effect/http";
import type { HttpClientResponse } from "effect/http";
import { preview } from "vite-plus";
import type { PreviewServer } from "vite-plus";

import { toolingCompatibility } from "#/shared/config/index.ts";
import { Listing } from "#/shared/model/index.ts";

import { accessibilityProblems } from "./accessibility.ts";
import { BuildError } from "./build-error.ts";
import { checkedPage, pageProblems } from "./page-checks.ts";
import type { Checked } from "./page-checks.ts";
import { PRERENDER_HEADER, PRERENDER_LIST, fileOf, linksOf, pagePath } from "./prerender-paths.ts";

const OK = 200;
const MISSING = 404;
const HTML = "text/html";
const LOOPBACK = "127.0.0.1";
const ANY_PORT = 0;
const NAME = "plover-prerender";

/** @internal */
export interface PrerenderTarget {
  readonly root: string;
  readonly worker: string;
  readonly client: string;
  readonly base: string;
}

type Answer = HttpClientResponse.HttpClientResponse;

type Failure = BuildError | PlatformError.PlatformError | Schema.SchemaError;

type Files = FileSystem.FileSystem | Path.Path;

interface Site {
  readonly client: HttpClient.HttpClient;
}

interface Crawl {
  readonly queue: readonly string[];
  readonly seen: HashSet.HashSet<string>;
  readonly written: readonly string[];
  readonly checked: readonly Checked[];
}

const decodeListing = Schema.decodeUnknownEffect(Listing);

const encoder = new TextEncoder();

/** @internal */
export interface Prerendered {
  readonly written: readonly string[];
  readonly page: Readonly<Record<string, string>>;
}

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
    Effect.map(({ paths, page, published }) => ({
      paths: pipe(paths, Arr.map(pagePath(base))),
      page,
      published,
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

const writtenFile = (
  target: PrerenderTarget,
  name: string,
  html: string,
): Effect.Effect<void, PlatformError.PlatformError, Files> =>
  Effect.gen(function* write() {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const file = path.join(target.client, name);
    yield* fs.makeDirectory(path.dirname(file), { recursive: true });
    yield* fs.writeFileString(file, html);
  });

const written = (
  target: PrerenderTarget,
  page: string,
  html: string,
): Effect.Effect<void, PlatformError.PlatformError, Files> =>
  writtenFile(target, fileOf(target.base, page), html);

const audited = (page: string, html: string): Effect.Effect<Checked> =>
  accessibilityProblems(page, html).pipe(
    Effect.map((found) => {
      const checked = checkedPage(page, html);
      return { ...checked, problems: [...checked.problems, ...found] };
    }),
  );

const MISSING_FILE = "404.html";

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

const followed = (state: Crawl, checked: Checked, links: readonly string[]): Crawl => {
  const found = pipe(
    links,
    Arr.filter((link) => !HashSet.has(state.seen, link)),
  );
  return {
    queue: [...state.queue, ...found],
    seen: HashSet.union(state.seen, HashSet.fromIterable(found)),
    written: [...state.written, checked.page],
    checked: [...state.checked, checked],
  };
};

const recorded =
  (target: PrerenderTarget, state: Crawl, page: string) =>
  (html: string): Effect.Effect<Crawl, PlatformError.PlatformError, Files> =>
    audited(page, html).pipe(
      Effect.map((checked) => followed(state, checked, linksOf(target.base)(html))),
      Effect.tap(() => written(target, page, html)),
    );

const visit =
  (site: Site, target: PrerenderTarget) =>
  (state: Crawl, page: string): Effect.Effect<Crawl, Failure, Files> => {
    const next = Option.match({
      onNone: () => Effect.succeed(state),
      onSome: recorded(target, state, page),
    });
    return htmlOf(site, page).pipe(Effect.flatMap(next));
  };

const crawl =
  (site: Site, target: PrerenderTarget) =>
  (state: Crawl): Effect.Effect<Crawl, Failure, Files> =>
    Arr.match(state.queue, {
      onEmpty: () => Effect.succeed(state),
      onNonEmpty: ([page, ...rest]) =>
        visit(site, target)({ ...state, queue: rest }, page).pipe(
          Effect.flatMap(crawl(site, target)),
        ),
    });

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
      const { paths, page, published } = yield* listingFrom(site, target.base);
      const rendered = yield* crawl(
        site,
        target,
      )({ queue: paths, seen: HashSet.fromIterable(paths), written: [], checked: [] });
      const missing = yield* missingPage(site, target.base);
      yield* checkedPages(rendered.checked, missing);
      if (published) {
        yield* writtenFile(target, MISSING_FILE, missing.html);
      }
      return { written: rendered.written, page };
    }),
  );
