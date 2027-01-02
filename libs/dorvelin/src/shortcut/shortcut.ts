import { Array as Arr, Option, Predicate, Schema, String as Str, pipe } from "effect";

/**
 * @hime5 dorvelin.shortcut.keys
 * @stability experimental
 */
export const Shortcut = Schema.Struct({
  key: Schema.String,
  mod: Schema.optional(Schema.Boolean),
  ctrl: Schema.optional(Schema.Boolean),
  alt: Schema.optional(Schema.Boolean),
  shift: Schema.optional(Schema.Boolean),
  meta: Schema.optional(Schema.Boolean),
});

/** @stability experimental */
export type ShortcutKeys = typeof Shortcut.Type;

/** @hime5 dorvelin.shortcut.modifier */
interface Modifier {
  readonly held: (keys: ShortcutKeys, mac: boolean) => boolean;
  readonly spoken: string;
  readonly mac: string;
  readonly other: string;
}

/** @hime5 dorvelin.shortcut.modifiers */
const MODIFIERS: readonly Modifier[] = [
  {
    held: ({ ctrl, mod }, mac) => ctrl === true || (mod === true && !mac),
    spoken: "Control",
    mac: "⌃",
    other: "Ctrl",
  },
  { held: ({ alt }) => alt === true, spoken: "Alt", mac: "⌥", other: "Alt" },
  { held: ({ shift }) => shift === true, spoken: "Shift", mac: "⇧", other: "Shift" },
  {
    held: ({ meta, mod }, mac) => meta === true || (mod === true && mac),
    spoken: "Meta",
    mac: "⌘",
    other: "Win",
  },
];

/** @hime5 dorvelin.shortcut.names */
const KEY_NAMES: Readonly<Record<string, string>> = {
  ArrowUp: "↑",
  ArrowDown: "↓",
  ArrowLeft: "←",
  ArrowRight: "→",
  Enter: "↵",
  Escape: "Esc",
  Backspace: "⌫",
  " ": "Space",
};

const heldIn = (keys: ShortcutKeys, mac: boolean): readonly Modifier[] =>
  pipe(
    MODIFIERS,
    Arr.filter(({ held }) => held(keys, mac)),
  );

const keyName = (key: string): string =>
  pipe(
    Option.fromUndefinedOr(KEY_NAMES[key]),
    Option.getOrElse(() => Str.capitalize(key)),
  );

/**
 * @hime5 dorvelin.shortcut.is-mac
 * @stability experimental
 */
export const IS_MAC: boolean =
  Predicate.hasProperty(globalThis, "navigator") &&
  pipe(globalThis.navigator.userAgent, Str.includes("Mac"));

/** @stability experimental */
export const shortcutText = (keys: ShortcutKeys, mac: boolean = IS_MAC): string => {
  const held = heldIn(keys, mac);
  if (mac) {
    return `${pipe(
      held,
      Arr.map((modifier) => modifier.mac),
      Arr.join(""),
    )}${keyName(keys.key)}`;
  }
  return pipe(
    held,
    Arr.map(({ other }) => other),
    Arr.append(keyName(keys.key)),
    Arr.join("+"),
  );
};

/** @stability experimental */
export const shortcutAttribute = (keys: ShortcutKeys, mac: boolean = IS_MAC): string =>
  pipe(
    heldIn(keys, mac),
    Arr.map(({ spoken }) => spoken),
    Arr.append(keys.key),
    Arr.join("+"),
  );

/**
 * @hime5 dorvelin.shortcut.with-shortcut
 * @internal
 */
export interface WithShortcut {
  readonly value: string;
  readonly shortcut?: ShortcutKeys | undefined;
}

/** @internal */
export const shortcutOf = (
  items: readonly WithShortcut[],
  value: string,
): { readonly attribute: string | undefined; readonly text: string } => {
  const keys = pipe(
    items,
    Arr.findFirst((item) => item.value === value),
    Option.flatMap(({ shortcut }) => Option.fromUndefinedOr(shortcut)),
  );
  return {
    attribute: pipe(
      keys,
      Option.map((held) => shortcutAttribute(held)),
      Option.getOrUndefined,
    ),
    text: pipe(
      keys,
      Option.map((held) => shortcutText(held)),
      Option.getOrElse(() => ""),
    ),
  };
};
