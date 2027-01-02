import { Array as Arr, Option, Predicate, String as Str, pipe } from "effect";

/**
 * @hime5 plover.design-system.slot-attribute
 * @internal
 */
export const SLOT = "data-slot";

/** @hime5 plover.design-system.attributable */
interface Attributable {
  readonly attr: (name: string, value: string) => unknown;
}

/** @hime5 plover.design-system.callable */
type Callable = (...args: readonly unknown[]) => unknown;

const isCallable: Predicate.Refinement<unknown, Callable> = (value): value is Callable =>
  Predicate.isFunction(value);

const isAttributable: Predicate.Refinement<unknown, Attributable> = (
  value,
): value is Attributable =>
  Predicate.hasProperty(value, "attr") && Predicate.isFunction(value.attr);

const marked = (slot: string, value: unknown): unknown => {
  if (isAttributable(value)) {
    return value.attr(SLOT, slot);
  }
  return value;
};

const called = (target: unknown, args: readonly unknown[]): unknown => {
  if (isCallable(target)) {
    return target(...args);
  }
  return target;
};

const kebab = (part: string): string =>
  pipe(
    Str.split(part, ""),
    Arr.map((letter) => {
      const lower = Str.toLowerCase(letter);
      if (lower === letter) {
        return letter;
      }
      return `-${lower}`;
    }),
    Arr.join(""),
  );

const slotOf = (name: string, part: string | symbol): string => `${name}-${kebab(String(part))}`;

/** @internal */
export const slotted = <Parts extends object>(name: string, parts: Parts): Parts =>
  new Proxy(parts, {
    get: (target, key): unknown => {
      if (!Predicate.hasProperty(target, key)) {
        return Option.none<unknown>().pipe(Option.getOrUndefined);
      }
      const found = target[key];
      if (!isCallable(found)) {
        return found;
      }
      const slot = slotOf(name, key);
      return (element: unknown, ...rest: readonly unknown[]): unknown =>
        marked(slot, found(marked(slot, element), ...rest));
    },
  });

const withSlottedView = (name: string, options: unknown): Option.Option<object> => {
  if (Predicate.hasProperty(options, "view") && isCallable(options.view)) {
    const { view } = options;
    return Option.some({ ...options, view: (parts: object) => view(slotted(name, parts)) });
  }
  return Option.none();
};

/** @internal */
export const kitComponent = <Component extends object>(
  name: string,
  component: Component,
): Component =>
  new Proxy(component, {
    apply: (target, _self, args: readonly unknown[]): unknown => {
      const [html, options, ...rest] = args;
      return Option.match(withSlottedView(name, options), {
        onNone: () => called(target, args),
        onSome: (slottedOptions) => called(target, [html, slottedOptions, ...rest]),
      });
    },
  });

/** @internal */
export const kitElement = <Make extends object>(name: string, make: Make): Make =>
  new Proxy(make, {
    apply: (target, _self, args: readonly unknown[]): unknown => marked(name, called(target, args)),
  });

/**
 * @hime5 plover.build-app.pure-wrappers
 * @internal
 */
export const PURE_WRAPPERS = ["kitComponent", "kitElement"];
