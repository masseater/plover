import type { ActNode } from "@r_masseater/plover-ui/design-system/index.ts";
import { Array as Arr, Option, Record as Rec, pipe } from "effect";

import { ONE } from "./arithmetic.ts";
import { isInFlow } from "./flow.ts";
import { painted } from "./paints.ts";
import type { Plan } from "./plan.ts";
import type { Naming } from "./stylesheet.ts";
import type { Part } from "./take.ts";

/** @hime5 plover.plover-act.score.troupe */
interface Troupe {
  readonly plan: Plan;
  readonly naming: Naming;
  readonly kept: ReadonlySet<number>;
}

/** @hime5 plover.plover-act.score.plain */
const PLAIN = "span";

/** @hime5 plover.plover-act.score.grown */
const GROWN: ReadonlySet<string> = new Set(["act-before", "act-after"]);

/** @hime5 plover.plover-act.score.bare */
const BARE = "";

const paintedNode =
  (paint: (text: string) => string) =>
  (node: ActNode): ActNode => ({
    ...node,
    attrs: pipe(node.attrs ?? {}, Rec.map(paint)),
    children: pipe(node.children ?? [], Arr.map(paintedNode(paint))),
  });

const tagOf = ({ tag }: Part): string => {
  if (GROWN.has(tag)) {
    return PLAIN;
  }
  return tag;
};

const drawnNode = (plan: Plan, { drawing }: Part): ActNode => {
  const paint = paintedNode(painted(plan.palette));
  const [node = { tag: BARE }] = pipe(drawing, Arr.map(paint));
  return node;
};

const leafNode = ({ plan, naming }: Troupe, part: Part, order: number): Option.Option<ActNode> => {
  const text = Arr.join(part.texts, "");
  if (part.kind === "drawing") {
    return Option.some({ ...drawnNode(plan, part), name: naming(order) });
  }
  if (part.kind !== "text") {
    return Option.none();
  }
  if (isInFlow(plan, order)) {
    return Option.some({ tag: BARE, text });
  }
  return Option.some({ tag: PLAIN, name: naming(order), text });
};

const filled = <Fields extends Partial<ActNode>>(
  isEmpty: boolean,
  fields: Fields,
): Partial<Fields> => {
  if (isEmpty) {
    return {};
  }
  return fields;
};

const childrenOf = (troupe: Troupe, parent: number): readonly ActNode[] => {
  const boxNode = (part: Part, order: number) => (): ActNode => {
    const { attrs } = part;
    const children = childrenOf(troupe, order);
    return {
      tag: tagOf(part),
      name: troupe.naming(order),
      ...filled(Rec.isEmptyReadonlyRecord(attrs), { attrs }),
      ...filled(Arr.isReadonlyArrayEmpty(children), { children }),
    };
  };
  return pipe(
    troupe.plan.parts,
    Arr.map((part, order) => ({ part, order })),
    Arr.filter(({ part, order }) => part.parent === parent && troupe.kept.has(order)),
    Arr.map(({ part, order }) =>
      pipe(leafNode(troupe, part, order), Option.getOrElse(boxNode(part, order))),
    ),
  );
};

/** @internal */
export const scoreIn = (troupe: Troupe): ActNode => ({
  tag: BARE,
  children: childrenOf(troupe, -ONE),
});
