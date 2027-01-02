import { Effect, Boolean as Bool, MutableRef, Option, Schema, pipe } from "effect";

import { behavior } from "#/behavior.ts";
import { KEY } from "#/keys.ts";
import { HALVES, SINGLE_UNIT } from "#/numbers.ts";

import { placeAt } from "./area.ts";
import type { Point } from "./area.ts";
import { Phase, trackPull } from "./drag.ts";

/** @hime5 dorvelin.behaviors.port-attribute */
const PORT = "data-port";

/**
 * @hime5 dorvelin.behaviors.link
 * @stability experimental
 */
export const Link = Schema.Struct({
  phase: Phase,
  from: Schema.String,
  to: Schema.NullOr(Schema.String),
  x: Schema.Finite,
  y: Schema.Finite,
});

/** @stability experimental */
export const linkSchema = (): typeof Link => Link;

type AnyLink = typeof Link.Type;

/** @internal */
export const markedBy = (target: EventTarget | null, name: string): Option.Option<string> =>
  pipe(
    Option.liftPredicate(target, (given) => given instanceof Element),
    Option.flatMap((element) => Option.fromNullOr(element.closest(`[${name}]`))),
    Option.flatMap((element) => Option.fromNullOr(element.getAttribute(name))),
  );

const portUnder = (node: HTMLElement, at: typeof Point.Type): Option.Option<string> =>
  markedBy(node.ownerDocument.elementFromPoint(at.x, at.y), PORT);

const centerOf = (node: HTMLElement, target: EventTarget | null): typeof Point.Type => {
  const element = pipe(
    Option.liftPredicate(target, (given) => given instanceof Element),
    Option.getOrElse(() => node),
  );
  const rect = element.getBoundingClientRect();
  return placeAt(node, { x: rect.left + rect.width / HALVES, y: rect.top + rect.height / HALVES });
};

const otherThan = (from: string, port: Option.Option<string>): Option.Option<string> =>
  pipe(
    port,
    Option.filter((other) => other !== from),
  );

const clickFinish =
  (
    node: HTMLElement,
    chosen: MutableRef.MutableRef<Option.Option<string>>,
    tell: (link: AnyLink) => void,
  ) =>
  (port: Option.Option<string>, event: MouseEvent | KeyboardEvent): void => {
    pipe(
      MutableRef.getAndSet(chosen, Option.none()),
      Option.map((from) => {
        const to = otherThan(from, port);
        const phase = Bool.match(Option.isSome(to), {
          onTrue: () => "end" as const,
          onFalse: () => "cancel" as const,
        });
        tell({ phase, from, to: Option.getOrNull(to), ...centerOf(node, event.target) });
        return from;
      }),
    );
  };

const byClicks = (
  node: HTMLElement,
  signal: AbortSignal,
  tell: (link: AnyLink) => void,
): Effect.Effect<void> =>
  Effect.sync(() => {
    const chosen = MutableRef.make(Option.none<string>());
    const finish = clickFinish(node, chosen, tell);
    node.addEventListener(
      "click",
      (event) => {
        const port = markedBy(event.target, PORT);
        if (pipe(MutableRef.get(chosen), Option.isSome)) {
          finish(port, event);
          return;
        }
        pipe(
          port,
          Option.map((from) => {
            MutableRef.set(chosen, port);
            tell({
              phase: "start",
              from,
              to: Option.getOrNull(Option.none()),
              ...centerOf(node, event.target),
            });
            return from;
          }),
        );
      },
      { signal },
    );
    node.addEventListener(
      "keydown",
      (event) => {
        if (event.key === KEY.Escape) {
          finish(Option.none(), event);
        }
      },
      { signal },
    );
  });

/** @stability experimental */
export const TrackConnect = behavior<AnyLink>()(
  "DorvelinTrackConnect",
  {},
  ({ node, signal, tell }) =>
    Effect.gen(function* attach() {
      yield* trackPull(node, {
        signal,
        accepts: ({ target }) => Option.isSome(markedBy(target, PORT)),
        pulled: ({ phase, origin, x, y }) => {
          const from = pipe(
            markedBy(origin, PORT),
            Option.getOrElse(() => ""),
          );
          const to = Option.getOrNull(otherThan(from, portUnder(node, { x, y })));
          tell({ phase, from, to, ...placeAt(node, { x, y }) });
        },
      });
      yield* byClicks(node, signal, tell);
    }),
);

/** @hime5 dorvelin.behaviors.bend */
const BEND = 0.5;

/** @stability experimental */
export const connectorPath = (
  from: typeof Point.Type,
  to: typeof Point.Type,
  bend: number = BEND,
): string => {
  const reach = Math.max(SINGLE_UNIT, Math.abs(to.x - from.x)) * bend;
  const leaves = `${from.x + reach},${from.y}`;
  const arrives = `${to.x - reach},${to.y}`;
  return `M ${from.x},${from.y} C ${leaves} ${arrives} ${to.x},${to.y}`;
};
