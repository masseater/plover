import { attributeOf, textOf } from "@r_masseater/quinvaro";
import { Array as Arr, Effect, HashMap, Option, Schema, Struct, pipe } from "effect";

import { accessibilityProblems } from "./accessibility.ts";
import { elementsOf } from "./html-ast.ts";
import { checkedPage } from "./page-checks.ts";
import type { Checked } from "./page-checks.ts";

/** @internal */
export const audited = (page: string, html: string): Effect.Effect<Checked> =>
  accessibilityProblems(page, html).pipe(
    Effect.map((found) => {
      const checked = checkedPage(page, html);
      return { ...checked, problems: [...checked.problems, ...found] };
    }),
  );

/** @hime5 plover.audited-pages.audits-per-route */
const AUDITS_PER_ROUTE = 5;

/** @hime5 plover.audited-pages.shown-route */
const ShownRoute = Schema.Struct({ _tag: Schema.String });

/** @hime5 plover.audited-pages.shell */
const Shell = Schema.Struct({ "/Plover": Schema.Struct({ route: ShownRoute }) });

const decodeShell = Schema.decodeUnknownOption(Schema.fromJsonString(Shell));

const routeOf = (html: string): Option.Option<string> =>
  pipe(
    elementsOf(html),
    Arr.findFirst(
      (element) =>
        element.tagName === "script" &&
        Option.contains(attributeOf("id")(element), "state") &&
        Option.contains(attributeOf("type")(element), "application/json"),
    ),
    Option.map(textOf),
    Option.flatMap(decodeShell),
    Option.map((shell) => Struct.get(shell["/Plover"].route, "_tag")),
  );

/**
 * @hime5 plover.audited-pages.audits
 * @internal
 */
export type Audits = HashMap.HashMap<string, readonly string[]>;

/**
 * @hime5 plover.audited-pages.sampled
 * @internal
 */
export interface Sampled {
  readonly checked: Checked;
  readonly audits: Audits;
}

const auditedAs = (page: string, html: string, audits: Audits): Effect.Effect<Sampled> =>
  audited(page, html).pipe(Effect.map((checked) => ({ checked, audits })));

/** @internal */
export const sampled = (audits: Audits, page: string, html: string): Effect.Effect<Sampled> =>
  Option.match(routeOf(html), {
    onNone: () => auditedAs(page, html, audits),
    onSome: (route) => {
      const done = pipe(
        HashMap.get(audits, route),
        Option.getOrElse((): readonly string[] => []),
      );
      if (Arr.length(done) >= AUDITS_PER_ROUTE) {
        return Effect.succeed({ checked: checkedPage(page, html), audits });
      }
      return auditedAs(page, html, HashMap.set(audits, route, Arr.append(done, page)));
    },
  });
