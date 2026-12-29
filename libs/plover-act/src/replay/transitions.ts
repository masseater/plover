import { Effect } from "effect";

/** @hime5 plover.plover-act.replay.transitions.settled */
const SETTLED = "* { transition: none !important; }";

/**
 * @hime5 plover.plover-act.replay.transitions.quiet
 * @internal
 */
export type Quiet = <Result>(work: () => Result) => Result;

const restarted = (stage: Element, change: () => void): void => {
  const look = stage.getAttribute("style") ?? "";
  stage.setAttribute("style", `${look}; display: none !important`);
  stage.getBoundingClientRect();
  change();
  stage.getBoundingClientRect();
  stage.setAttribute("style", look);
  stage.getBoundingClientRect();
};

/** @internal */
export const quietIn = (stage: Element): Effect.Effect<Quiet> =>
  Effect.map(
    Effect.promise(() => new CSSStyleSheet().replace(SETTLED)),
    (settled) => (work) => {
      const own = [...document.adoptedStyleSheets];
      document.adoptedStyleSheets = [...own, settled];
      const result = work();
      restarted(stage, () => {
        document.adoptedStyleSheets = own;
      });
      return result;
    },
  );
