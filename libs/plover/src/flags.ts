import { Config, Effect, String as Str } from "effect";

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

/** @stability experimental */
export const defineFlag = <const Key extends string>({
  key,
  expiresOn,
  defaultValue,
}: FlagOptions<Key>): Flag<Key> => ({
  key,
  expiresOn,
  enabled: Config.Boolean(`${PREFIX}${Str.toUpperCase(Str.replaceAll("-", "_")(key))}`).pipe(
    Config.withDefault(defaultValue),
    Effect.orDie,
  ),
});
