import { Array as Arr, Effect, HashMap, Option, Schema, Struct, pipe } from "effect";
import { Window } from "happy-dom";

import { accessibilityProblems } from "./accessibility.ts";
import { checkedPage } from "./page-checks.ts";
import type { Checked } from "./page-checks.ts";

/** @hime5 plover.audited-pages.window */
const window = new Window({ url: "http://plover.invalid" });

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

/** @hime5 plover.audited-pages.state-selector */
const STATE_SELECTOR = 'script#state[type="application/json"]';

/** @hime5 plover.audited-pages.shown-route */
const ShownRoute = Schema.Struct({ _tag: Schema.String });

/** @hime5 plover.audited-pages.shell */
const Shell = Schema.Struct({ "/Plover": Schema.Struct({ route: ShownRoute }) });

const decodeShell = Schema.decodeUnknownOption(Schema.fromJsonString(Shell));

const routeOf = (html: string): Option.Option<string> => {
  const document = new window.DOMParser().parseFromString(html, "text/html");
  const stateElement = document.querySelector(STATE_SELECTOR);
  if (stateElement === null) {
    return Option.none();
  }
  return pipe(
    Option.fromNullishOr(stateElement.textContent),
    Option.flatMap(decodeShell),
    Option.map((shell) => Struct.get(shell["/Plover"].route, "_tag")),
  );
};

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
