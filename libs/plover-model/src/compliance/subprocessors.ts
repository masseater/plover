import type { serverPageHeaders } from "@r_masseater/workers-otel/security-headers";
import {
  flow,
  Effect,
  Array as Arr,
  MutableHashSet,
  MutableRef,
  Option,
  Order,
  Record as Rec,
  String as Str,
  pipe,
} from "effect";

type PageSources = Parameters<typeof serverPageHeaders>[0];

/** @hime5 plover.subprocessors.destinations */
const destinations = MutableHashSet.empty<string>();

/** @hime5 plover.subprocessors.user-supplied */
const userSupplied = MutableRef.make(false);

/** @internal */
export const declareDestinations = flow(
  (hosts: readonly string[] | "user-supplied"): Effect.Effect<number> =>
    Effect.sync(() => {
      if (hosts === "user-supplied") {
        MutableRef.set(userSupplied, true);
        return MutableHashSet.size(destinations);
      }
      for (const host of hosts) {
        MutableHashSet.add(destinations, Str.toLowerCase(host));
      }
      return MutableHashSet.size(destinations);
    }),
  Effect.runSync,
);

/**
 * @hime5 plover.subprocessors.subprocessors
 * @stability experimental
 */
export interface Subprocessors {
  readonly browser: Readonly<Record<string, readonly string[]>>;
  readonly server: readonly string[];
  readonly userSupplied: boolean;
}

/** @hime5 plover.subprocessors.source-kinds */
const SOURCE_KINDS: readonly (keyof PageSources)[] = [
  "image",
  "frame",
  "script",
  "style",
  "worker",
  "font",
  "connect",
];

const isOrigin = (source: string): boolean => Str.startsWith("https://")(source);

const originsOf = (csp: PageSources, kind: keyof PageSources): readonly string[] =>
  pipe(
    Option.fromUndefinedOr(csp[kind]),
    Option.getOrElse((): readonly string[] => []),
    Arr.filter(isOrigin),
  );

/** @internal */
export const subprocessorsOf = (csp: PageSources): Subprocessors => ({
  browser: pipe(
    Rec.fromIterableWith(SOURCE_KINDS, (kind) => [kind, originsOf(csp, kind)]),
    Rec.filter(Arr.isReadonlyArrayNonEmpty),
  ),
  server: pipe(Arr.fromIterable(destinations), (hosts) => Arr.sort(hosts, Order.String)),
  userSupplied: MutableRef.get(userSupplied),
});
