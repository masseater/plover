import { Option, Predicate, pipe } from "effect";

import { tagOf } from "./descriptor.ts";
import type { PartDescriptor } from "./descriptor.ts";
import { EXCHANGE } from "./exchange.ts";
import { anchored, answererOf, isCallable, partsWith } from "./wrap.ts";
import type { Answerer } from "./wrap.ts";

/** @stability experimental */
export interface ElementDescriptor<Props, Event> extends PartDescriptor<Props, Event> {
  readonly handler: string;
}

/** @stability experimental */
export interface MadeWith<Props> {
  readonly props?: Props | undefined;
}

const handlerIn = (options: object, handler: string): Option.Option<unknown> =>
  pipe(
    Option.liftPredicate(options, Predicate.hasProperty(handler)),
    Option.map((given) => given[handler]),
    Option.filter(Predicate.isNotUndefined),
  );

const messageOf = (options: object, handler: string, event: unknown): unknown =>
  pipe(
    handlerIn(options, handler),
    Option.map((given) => {
      if (isCallable(given)) {
        return given(event);
      }
      return given;
    }),
    Option.getOrUndefined,
  );

const heardOptions = (
  options: object,
  { handler, kind }: Readonly<{ handler: string; kind: string }>,
): object =>
  pipe(
    handlerIn(options, handler),
    Option.filter(isCallable),
    Option.match({
      onNone: () => options,
      onSome: (given) => ({
        ...options,
        [handler]: (event: unknown): unknown => {
          EXCHANGE.tell({ by: "person", kind, event: tagOf(event) });
          return given(event);
        },
      }),
    }),
  );

const withView = (answerer: Answerer, anchors: readonly string[], options: object): object => {
  if (!Predicate.hasProperty(options, "view") || !isCallable(options.view)) {
    return options;
  }
  const { view } = options;
  const names = {
    kind: answerer.kind,
    anchors,
    items: [],
    option: Option.none<string>(),
    member: Option.none<string>(),
  };
  return { ...options, view: (parts: object): unknown => view(partsWith(answerer, names, parts)) };
};

/** @stability experimental */
export const describeElement = <Make extends object, Props, Event>(
  make: Make,
  descriptor: ElementDescriptor<Props, Event>,
  propsOf: (options: MadeWith<Props>) => Props,
): Make =>
  new Proxy(make, {
    apply: (target, _self, args: readonly unknown[]): unknown => {
      const [html, given = {}, ...rest] = args;
      if (!isCallable(target) || !Predicate.isObject(given)) {
        return target;
      }
      const answerer = answererOf(descriptor, {
        props: propsOf(given),
        send: (event) => messageOf(given, descriptor.handler, event),
      });
      const options = withView(answerer, descriptor.anchors, heardOptions(given, descriptor));
      const made = target(html, options, ...rest);
      if (Predicate.hasProperty(given, "view")) {
        return made;
      }
      return anchored(answerer, made);
    },
  });
