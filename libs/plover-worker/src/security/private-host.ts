import { Array as Arr, Number as Num, Option, String as Str, pipe } from "effect";

/** @hime5 plover.private-host.blocked-names */
const BLOCKED_NAMES: ReadonlySet<string> = new Set([
  "localhost",
  "metadata.google.internal",
  "metadata",
  "instance-data",
]);

/** @hime5 plover.private-host.blocked-suffixes */
const BLOCKED_SUFFIXES = [".localhost", ".internal", ".local"];

/** @hime5 plover.private-host.v4-blocks */
const V4_BLOCKS = [
  "0.0.0.0/8",
  "10.0.0.0/8",
  "100.64.0.0/10",
  "127.0.0.0/8",
  "169.254.0.0/16",
  "172.16.0.0/12",
  "192.0.0.0/24",
  "192.0.2.0/24",
  "192.88.99.0/24",
  "192.168.0.0/16",
  "198.18.0.0/15",
  "198.51.100.0/24",
  "203.0.113.0/24",
  "224.0.0.0/3",
];

/** @hime5 plover.private-host.v6-global */
const V6_GLOBAL = "2000::/3";

/** @hime5 plover.private-host.v6-blocks */
const V6_BLOCKS = ["2001::/23", "2001:db8::/32", "2002::/16", "3fff::/20"];

/** @hime5 plover.private-host.family */
interface Family {
  readonly separator: string;
  readonly radix: number;
  readonly groups: number;
  readonly groupBits: number;
}

/** @hime5 plover.private-host.v4 */
const V4: Family = { separator: ".", radix: 10, groups: 4, groupBits: 8 };

/** @hime5 plover.private-host.v6-start */
const V6_START: Family = { separator: ":", radix: 16, groups: 2, groupBits: 16 };

/** @hime5 plover.private-host.no-amount */
const NO_AMOUNT = 0;

/** @hime5 plover.private-host.squared */
const SQUARED = 2;

/** @hime5 plover.private-host.place-step */
const PLACE_STEP = 1;

const placeOf = ({ separator, radix, groups, groupBits }: Family, address: string): number =>
  pipe(
    address,
    Str.split(separator),
    Arr.map((group) => Number.parseInt(group, radix)),
    Arr.takeWhile((group) => !Number.isNaN(group)),
    Arr.pad(groups, NO_AMOUNT),
    Arr.map((group, nth) => group / SQUARED ** (groupBits * (nth + PLACE_STEP))),
    Num.sumAll,
  );

const isIn =
  (family: Family, address: string) =>
  (block: string): boolean => {
    const [network, bits] = Str.split("/")(block);
    const blocks = SQUARED ** Number(bits);
    const blockOf = (of: string): number => Math.floor(placeOf(family, of) * blocks);
    return blockOf(address) === blockOf(network);
  };

const isV4 = (name: string): boolean =>
  pipe(
    Str.split(".")(name),
    Arr.every((part) => Option.isSome(Num.parse(part))),
  );

const isPrivateAddress = (name: string): boolean => {
  if (Str.startsWith("[")(name)) {
    const inV6 = isIn(V6_START, Str.replace("[", "")(name));
    return !inV6(V6_GLOBAL) || pipe(V6_BLOCKS, Arr.some(inV6));
  }
  return isV4(name) && pipe(V4_BLOCKS, Arr.some(isIn(V4, name)));
};

/** @internal */
export const rootless = (hostname: string): string =>
  Str.replace(/\.+$/u, "")(Str.toLowerCase(hostname));

/** @internal */
export const isPrivateHost = (hostname: string): boolean => {
  const name = rootless(hostname);
  return (
    BLOCKED_NAMES.has(name) ||
    pipe(
      BLOCKED_SUFFIXES,
      Arr.some((suffix) => Str.endsWith(suffix)(name)),
    ) ||
    isPrivateAddress(name)
  );
};
