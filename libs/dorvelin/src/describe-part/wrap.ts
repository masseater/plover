import { Array as Arr, Option, Predicate, Result, pipe } from "effect";

import { actionsOf, tagOf } from "./descriptor.ts";
import type { PartDescriptor } from "./descriptor.ts";
import {
  EXCHANGE,
  ITEM_ATTRIBUTE,
  OPTION_ATTRIBUTE,
  actor,
  eventOf,
  markerOf,
} from "./exchange.ts";
import type { AgentAsk, AgentDoor, Reply } from "./exchange.ts";

/** @hime5 dorvelin.describe-part.markable */
interface Markable {
  readonly attr: (name: string, value: string) => Markable;
  readonly on: (name: string, handler: () => unknown) => Markable;
}

/**
 * @hime5 dorvelin.describe-part.callable
 * @internal
 */
export type Callable = (...args: readonly unknown[]) => unknown;

/** @internal */
export const isCallable: Predicate.Refinement<unknown, Callable> = (value): value is Callable =>
  Predicate.isFunction(value);

const isMarkable: Predicate.Refinement<unknown, Markable> = (value): value is Markable =>
  Predicate.hasProperty(value, "attr") &&
  Predicate.isFunction(value.attr) &&
  Predicate.hasProperty(value, "on") &&
  Predicate.isFunction(value.on);

/**
 * @hime5 dorvelin.describe-part.answerer
 * @internal
 */
export interface Answerer {
  readonly kind: string;
  readonly describe: (element: Element) => Reply;
  readonly request: (
    ask: AgentAsk,
    element: Element,
  ) => { readonly reply: Reply; readonly message: unknown };
}

/** @hime5 dorvelin.describe-part.no-message */
const NO_MESSAGE = Option.getOrUndefined(Option.none<unknown>());

const answered = (answerer: Answerer): unknown =>
  Option.match(EXCHANGE.asked, {
    onNone: () => NO_MESSAGE,
    onSome: ({ ask, answer, element }) =>
      Option.match(ask, {
        onNone: () => {
          answer(answerer.describe(element));
          return NO_MESSAGE;
        },
        onSome: (request) => {
          const { reply, message } = answerer.request(request, element);
          answer(reply);
          return message;
        },
      }),
  });

/** @internal */
export const anchored = (answerer: Answerer, element: unknown): unknown => {
  EXCHANGE.offered(answerer.kind);
  if (isMarkable(element)) {
    return element
      .attr(markerOf(answerer.kind), "")
      .on(eventOf(answerer.kind), () => answered(answerer));
  }
  return element;
};

const optionValueOf = (args: readonly unknown[]): Option.Option<string> => {
  const [first, second] = args;
  if (Predicate.hasProperty(first, "value") && Predicate.isString(first.value)) {
    return Option.some(first.value);
  }
  if (
    Predicate.hasProperty(first, "toast") &&
    Predicate.hasProperty(first.toast, "id") &&
    Predicate.isString(first.toast.id)
  ) {
    return Option.some(first.toast.id);
  }
  return Option.liftPredicate(second, Predicate.isString);
};

const optionMarked = (element: unknown, part: string, value: string): unknown => {
  if (isMarkable(element)) {
    return element.attr(OPTION_ATTRIBUTE, value).attr(ITEM_ATTRIBUTE, part);
  }
  return element;
};

const joined = (
  { kind, member }: Readonly<{ kind: string; member: Option.Option<string> }>,
  element: unknown,
): unknown =>
  Option.match(member, {
    onNone: () => element,
    onSome: (value) => optionMarked(element, kind, value),
  });

const optioned = (part: string, args: readonly unknown[], element: unknown): unknown =>
  Option.match(optionValueOf(args), {
    onNone: () => element,
    onSome: (value) => optionMarked(element, part, value),
  });

const emitted = (onEmit: unknown, event: unknown): unknown => {
  if (isCallable(onEmit)) {
    return onEmit(event);
  }
  const tag = tagOf(event);
  if (Predicate.hasProperty(onEmit, tag) && isCallable(onEmit[tag])) {
    return onEmit[tag](event);
  }
  return NO_MESSAGE;
};

/** @internal */
export const sentBy = (
  kind: string,
  event: unknown,
  message: unknown,
): { readonly reply: Reply; readonly message: unknown } => {
  if (Predicate.isUndefined(message)) {
    return { reply: { tag: "unheard" }, message };
  }
  EXCHANGE.tell({ by: "agent", kind, event: tagOf(event) });
  return { reply: { tag: "sent", event: tagOf(event) }, message };
};

/** @internal */
export const requested = <Props, Event>(
  descriptor: PartDescriptor<Props, Event>,
  state: Readonly<{ props: Props; element: Element; send: (event: Event) => unknown }>,
  ask: AgentAsk,
): { readonly reply: Reply; readonly message: unknown } =>
  pipe(
    Option.fromUndefinedOr(descriptor.actions[ask.action]),
    Result.fromOption(() => `no action named ${ask.action}`),
    Result.flatMap((action) =>
      EXCHANGE.performed(() => action.request(state.props, ask.value, state.element)),
    ),
    Result.match({
      onFailure: (reason) => ({ reply: { tag: "invalid" as const, reason }, message: NO_MESSAGE }),
      onSuccess: (made) => {
        if (made.tag === "event") {
          return sentBy(descriptor.kind, made.event, state.send(made.event));
        }
        EXCHANGE.tell({ by: "agent", kind: descriptor.kind, event: ask.action });
        return { reply: { tag: "sent" as const, event: ask.action }, message: NO_MESSAGE };
      },
    }),
  );

const doorsOf = <Props, Event>(
  descriptor: PartDescriptor<Props, Event>,
  props: Props,
  element: Element,
): readonly AgentDoor[] => {
  if (Predicate.isUndefined(descriptor.doors)) {
    return [];
  }
  return descriptor.doors(props, element);
};

/** @internal */
export const answererOf = <Props, Event>(
  descriptor: PartDescriptor<Props, Event>,
  state: Readonly<{ props: Props; send: (event: Event) => unknown }>,
): Answerer => {
  const owner = {};
  return {
    kind: descriptor.kind,
    describe: (element) => ({
      tag: "described",
      description: {
        kind: descriptor.kind,
        owner,
        face: descriptor.face(state.props, element),
        actions: actionsOf(descriptor),
        doors: doorsOf(descriptor, state.props, element),
      },
    }),
    request: (ask, element) => requested(descriptor, { ...state, element }, ask),
  };
};

/** @internal */
export const partsWith = (
  answerer: Answerer,
  names: Readonly<{
    kind: string;
    anchors: readonly string[];
    items: readonly string[];
    option: Option.Option<string>;
    member: Option.Option<string>;
  }>,
  parts: object,
): object =>
  new Proxy(parts, {
    get: (target, key): unknown => {
      if (!Predicate.hasProperty(target, key)) {
        return NO_MESSAGE;
      }
      const found = target[key];
      if (!isCallable(found) || !Predicate.isString(key)) {
        return found;
      }
      const anchor = Arr.contains(names.anchors, key);
      const item = Arr.contains(names.items, key);
      if (!anchor && !item) {
        return found;
      }
      return (...args: readonly unknown[]): unknown => {
        const built = found(...args);
        if (item) {
          return optioned(key, args, built);
        }
        return pipe(
          names.option,
          Option.map((value) => optionMarked(built, names.kind, value)),
          Option.getOrElse(() => joined(names, anchored(answerer, built))),
        );
      };
    },
  });

/**
 * @hime5 dorvelin.describe-part.describable
 * @stability experimental
 */
export interface Describable {
  readonly props: { readonly Type: unknown };
  readonly events: { readonly Type: unknown };
}

const isPropsOf =
  <Props, Event>(_descriptor: PartDescriptor<Props, Event>): Predicate.Refinement<unknown, Props> =>
  (props): props is Props =>
    Predicate.isObject(props);

const propsIn = (options: object): unknown => {
  if (Predicate.hasProperty(options, "props") && Predicate.isNotUndefined(options.props)) {
    return options.props;
  }
  return {};
};

const described = <Props, Event>(
  descriptor: PartDescriptor<Props, Event>,
  options: object,
): object => {
  if (!Predicate.hasProperty(options, "view") || !isCallable(options.view)) {
    return options;
  }
  const props = propsIn(options);
  if (!isPropsOf(descriptor)(props)) {
    return options;
  }
  const { view } = options;
  const onEmit = pipe(
    Option.liftPredicate(options, Predicate.hasProperty("onEmit")),
    Option.map((given) => given.onEmit),
    Option.getOrUndefined,
  );
  const answerer = answererOf(descriptor, {
    props,
    send: (event) => emitted(onEmit, event),
  });
  const names = {
    kind: descriptor.kind,
    anchors: descriptor.anchors,
    items: descriptor.items ?? [],
    option: pipe(
      Option.fromUndefinedOr(descriptor.option),
      Option.map((option) => option(props)),
    ),
    member: pipe(
      Option.fromUndefinedOr(descriptor.member),
      Option.flatMapNullishOr((member) => member(props)),
    ),
  };
  return {
    ...options,
    onEmit: (event: unknown): unknown => {
      EXCHANGE.tell({ by: actor(), kind: descriptor.kind, event: tagOf(event) });
      return emitted(onEmit, event);
    },
    view: (parts: object): unknown => view(partsWith(answerer, names, parts)),
  };
};

/** @stability experimental */
export const describeAs = <Component extends object, Props, Event>(
  component: Component,
  descriptor: PartDescriptor<Props, Event>,
): Component =>
  new Proxy(component, {
    apply: (target, _self, args: readonly unknown[]): unknown => {
      const [html, options, ...rest] = args;
      if (!isCallable(target)) {
        return target;
      }
      if (!Predicate.isObject(options)) {
        return target(...args);
      }
      return target(html, described(descriptor, options), ...rest);
    },
  });

/** @stability experimental */
export const describePart = <Component extends Describable>(
  component: Component,
  descriptor: PartDescriptor<Component["props"]["Type"], Component["events"]["Type"]>,
): Component => describeAs(component, descriptor);
