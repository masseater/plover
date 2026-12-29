import { attributeOf, textOf } from "@r_masseater/quinvaro";
import { Array as Arr, Effect, Option, String as Str, pipe } from "effect";
import { Base64 } from "effect/encoding";
import { defaultTreeAdapter, parse } from "parse5";
import type { DefaultTreeAdapterTypes } from "parse5";

import {
  ASSET_CACHE_CONTROL,
  SECURITY_HEADERS,
  detachLines,
  headerLines,
  renderHeadersFile,
} from "#/policy/index.ts";

/** @hime5 workers-otel.static.page-headers */
export type PageHeaders = Readonly<{ path: string; headers: Readonly<Record<string, string>> }>;

/** @hime5 workers-otel.static.page-hashes */
export type PageHashes = Readonly<{ page: string; hashes: readonly string[] }>;

/** @hime5 workers-otel.static.utf8-encoder */
const encoder = new TextEncoder();

/** @hime5 workers-otel.static.index-page */
const INDEX_PAGE = "index.html";

/** @hime5 workers-otel.static.html-extension */
const HTML_EXTENSION = ".html";

/** @hime5 workers-otel.static.inline-script */
const SCRIPT_TAG = "script";

/** @hime5 workers-otel.static.inline-style */
const STYLE_TAG = "style";

/** @hime5 workers-otel.static.external-script */
const SRC_ATTRIBUTE = "src";

/** @hime5 workers-otel.static.script-type */
const TYPE_ATTRIBUTE = "type";

/** @hime5 workers-otel.static.checked-script-types */
const CHECKED_TYPES: ReadonlySet<string> = new Set([
  "",
  "module",
  "importmap",
  "speculationrules",
  "application/ecmascript",
  "application/javascript",
  "application/x-ecmascript",
  "application/x-javascript",
  "text/ecmascript",
  "text/javascript",
  "text/javascript1.0",
  "text/javascript1.1",
  "text/javascript1.2",
  "text/javascript1.3",
  "text/javascript1.4",
  "text/javascript1.5",
  "text/jscript",
  "text/livescript",
  "text/x-ecmascript",
  "text/x-javascript",
]);

/** @hime5 workers-otel.static.path-start */
const PATH_START = 0;

const pageRule = ({ path, headers }: PageHeaders): readonly string[] => [
  path,
  ...detachLines(headers),
  ...headerLines(headers),
];

const immutableRule = (path: string): readonly string[] => [
  path,
  `  Cache-Control: ${ASSET_CACHE_CONTROL}`,
];

export const headersFileFor =
  (immutablePaths: readonly string[]) =>
  ({
    documentHeaders,
    pages,
  }: Readonly<{
    documentHeaders: Readonly<Record<string, string>>;
    pages: readonly PageHeaders[];
  }>): string => {
    const rules = [
      ["/*", ...headerLines({ ...SECURITY_HEADERS, ...documentHeaders })],
      ...pipe(pages, Arr.map(pageRule)),
      ...pipe(immutablePaths, Arr.map(immutableRule)),
    ];
    return renderHeadersFile(rules);
  };

export const sourceHash = (body: string): Effect.Effect<string> =>
  Effect.promise(() => crypto.subtle.digest("SHA-256", encoder.encode(body))).pipe(
    Effect.map((digest) => `'sha256-${Base64.encode(new Uint8Array(digest))}'`),
  );

/** @hime5 workers-otel.static.node */
type Node = DefaultTreeAdapterTypes.Node;

/** @hime5 workers-otel.static.element */
type Element = DefaultTreeAdapterTypes.Element;

const childrenOf = (node: Node): readonly Node[] => {
  if ("content" in node) {
    return node.content.childNodes;
  }
  if ("childNodes" in node) {
    return node.childNodes;
  }
  return [];
};

const collectElements = (node: Node, tagName: string): readonly Element[] => [
  ...pipe(
    [node],
    Arr.filter((self) => defaultTreeAdapter.isElementNode(self)),
    Arr.filter((element) => element.tagName === tagName),
  ),
  ...pipe(
    childrenOf(node),
    Arr.flatMap((child) => collectElements(child, tagName)),
  ),
];

const isCheckedScript = (script: Element): boolean =>
  Option.isNone(attributeOf(SRC_ATTRIBUTE)(script)) &&
  pipe(
    attributeOf(TYPE_ATTRIBUTE)(script),
    Option.match({
      onNone: () => true,
      onSome: (type) => CHECKED_TYPES.has(Str.toLowerCase(Str.trim(type))),
    }),
  );

const inlineHashes =
  (tagName: string, keep: (element: Element) => boolean) =>
  (html: string): Effect.Effect<readonly string[]> =>
    pipe(
      collectElements(parse(html, { scriptingEnabled: false }), tagName),
      Arr.filter(keep),
      Arr.map(textOf),
      Arr.dedupe,
      (items) => Effect.forEach(items, sourceHash, { concurrency: 1 }),
    );

export const inlineScriptHashes = inlineHashes(SCRIPT_TAG, isCheckedScript);

export const inlineStyleHashes = inlineHashes(STYLE_TAG, () => true);

const stripIndexPage = (page: string): string => {
  if (page === INDEX_PAGE || Str.endsWith(`/${INDEX_PAGE}`)(page)) {
    return Str.slice(PATH_START, page.length - INDEX_PAGE.length)(page);
  }
  return page;
};

export const pageSlug = (page: string): string => {
  const withoutIndex = stripIndexPage(page);
  if (Str.endsWith(HTML_EXTENSION)(withoutIndex)) {
    return Str.slice(PATH_START, withoutIndex.length - HTML_EXTENSION.length)(withoutIndex);
  }
  return withoutIndex;
};

export const pageHashes = <Failure, Requirements>({
  entries,
  read,
}: Readonly<{
  entries: readonly string[];
  read: (page: string) => Effect.Effect<string, Failure, Requirements>;
}>): Effect.Effect<readonly PageHashes[], Failure, Requirements> =>
  pipe(entries, Arr.filter(Str.endsWith(".html")), (items) =>
    Effect.forEach(
      items,
      (page) =>
        read(page).pipe(
          Effect.flatMap(inlineScriptHashes),
          Effect.map((hashes): PageHashes => ({ page, hashes })),
        ),
      { concurrency: 1 },
    ),
  );
