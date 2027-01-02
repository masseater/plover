import { Effect } from "effect";

/** @hime5 plover.plover-act.replay.transitions.settled */
const SETTLED = "* { transition: none !important; }";

/**
 * @hime5 plover.plover-act.replay.transitions.quiet
 * @internal
 */
export type Quiet = <Result>(work: () => Result) => Result;

/** @internal */
export const quietIn = (stage: Element): Effect.Effect<Quiet> =>
  Effect.map(
    Effect.promise(() => new CSSStyleSheet().replace(SETTLED)),
    (settled) => (work) => {
      const own = [...document.adoptedStyleSheets];
      document.adoptedStyleSheets = [...own, settled];
      const result = work();
      const look = stage.getAttribute("style") ?? "";
      const styled = (style: string): DOMRect => {
        stage.setAttribute("style", style);
        return stage.getBoundingClientRect();
      };
      styled(`${look}; display: none !important`);
      document.adoptedStyleSheets = own;
      stage.getBoundingClientRect();
      styled(look);
      return result;
    },
  );
