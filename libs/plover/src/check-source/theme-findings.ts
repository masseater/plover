import { REPLACED_TAGS } from "@r_masseater/plover-ui/raw-elements.ts";
import { Array as Arr, Option, String as Str, pipe } from "effect";
import type { ESTree } from "vite/rolldown/utils";

import { keyName } from "#/parse-source/index.ts";

import { bypassesTheme } from "./part-imports.ts";
import type { Loading } from "./part-imports.ts";
import type { Finding } from "./source-gate.ts";

export type { Loading } from "./part-imports.ts";

/**
 * @hime5 plover.theme-findings.replacements
 * @internal
 */
export const REPLACEMENTS: ReadonlyMap<string, string> = new Map(REPLACED_TAGS);

/**
 * @hime5 plover.theme-findings.parts-entry
 * @internal
 */
export const PARTS_ENTRY = "@r_masseater/plover/ui";

/**
 * @hime5 plover.theme-findings.dom-look-invariant
 * @internal
 */
export const DOM_LOOK = "plover/design-system-only/dom-look";

/**
 * @hime5 plover.theme-findings.sheet-extensions
 * @internal
 */
export const SHEETS: ReadonlySet<string> = new Set([".css", ".scss", ".sass", ".less", ".styl"]);

const pathOf = (source: string): string => pipe(source, Str.split("?"), Arr.headNonEmpty);

/** @internal */
export const isSheet = (source: string): boolean =>
  pipe(
    Arr.fromIterable(SHEETS),
    Arr.some((extension) => Str.endsWith(extension)(pathOf(source))),
  );

/**
 * @hime5 plover.theme-findings.style-sheet-invariant
 * @internal
 */
export const STYLE_SHEET = "plover/design-system-only/style-sheet";

const sheetFinding = (at: number, source: string): Finding => ({
  invariantId: STYLE_SHEET,
  at,
  problem: `${source} is a hand-written style sheet that bypasses the theme of the app.`,
  fix: `Move its colors into defineTheme in src/theme.ts and its layout into the parts of ${PARTS_ENTRY}.`,
});

const importFinding = (at: number, source: string): Finding => ({
  invariantId: "plover/design-system-only/import",
  at,
  problem: `${source} gives parts that bypass the theme of the app.`,
  fix: `Import the part from ${PARTS_ENTRY}.`,
});

/** @internal */
export const lookFinding = (at: number, what: string): Finding => ({
  invariantId: "plover/design-system-only/look",
  at,
  problem: `${what} sets the look of an element by hand.`,
  fix: `Lay it out with Stack, Cluster, Grid, Split, Surface, Text or another part of ${PARTS_ENTRY}.`,
});

/** @internal */
export const domLookFinding = (at: number, what: string): Finding => ({
  invariantId: DOM_LOOK,
  at,
  problem: `${what} sets the look of an element by hand.`,
  fix: `Build the element with dom() and the parts of ${PARTS_ENTRY}, and size it with place().`,
});

/** @internal */
export const tagFinding = (at: number, tag: string): Finding => ({
  invariantId: "plover/design-system-only/raw-element",
  at,
  problem: `html.${tag} is a bare element that the theme does not reach.`,
  fix: `Use ${Option.getOrElse(Option.fromUndefinedOr(REPLACEMENTS.get(tag)), () => "a part")} from ${PARTS_ENTRY}.`,
});

const sourceOf = (node: ESTree.Node | null | undefined): Option.Option<string> =>
  pipe(Option.fromNullishOr(node), Option.flatMap(keyName));

/** @internal */
export const loadFindings = (node: Loading): readonly Finding[] =>
  pipe(
    sourceOf(node.source),
    Option.toArray,
    Arr.flatMap((specifier): readonly Finding[] => {
      if (bypassesTheme(node, specifier)) {
        return [importFinding(node.start, specifier)];
      }
      if (isSheet(specifier)) {
        return [sheetFinding(node.start, specifier)];
      }
      return [];
    }),
  );
