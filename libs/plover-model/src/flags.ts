import { Array as Arr, Config, Effect, MutableRef, String as Str } from "effect";

/**
 * @hime5 plover.flags.calendar-date
 * @stability experimental
 */
export type CalendarDate = `${number}-${number}-${number}`;

/** @stability experimental */
export interface FlagOptions<Key extends string> {
  readonly key: Key;
  readonly expiresOn: CalendarDate;
  readonly defaultValue: boolean;
}

/** @stability experimental */
export interface Flag<Key extends string> {
  readonly key: Key;
  readonly expiresOn: CalendarDate;
  readonly enabled: Effect.Effect<boolean>;
}

/** @hime5 plover.flags.prefix */
const PREFIX = "PLOVER_FLAG_";

/** @hime5 plover.flags.defined */
const defined = MutableRef.make<readonly Readonly<{ key: string; expiresOn: CalendarDate }>[]>([]);

/** @internal */
export const definedFlags = (): readonly Readonly<{ key: string; expiresOn: CalendarDate }>[] =>
  MutableRef.get(defined);

const remembered = <Key extends string>(flag: Flag<Key>): Flag<Key> => {
  MutableRef.update(defined, Arr.append({ key: flag.key, expiresOn: flag.expiresOn }));
  return flag;
};

const variableOf = (key: string): string =>
  `${PREFIX}${Str.toUpperCase(Str.replaceAll("-", "_")(key))}`;

/** @stability experimental */
export const defineFlag = <const Key extends string>({
  key,
  expiresOn,
  defaultValue,
}: FlagOptions<Key>): Flag<Key> =>
  remembered({
    key,
    expiresOn,
    enabled: Config.Boolean(variableOf(key)).pipe(Config.withDefault(defaultValue), Effect.orDie),
  });
