import { Array as Arr, DateTime, Option, Predicate, String as Str, pipe } from "effect";
import { Visitor } from "vite/rolldown/utils";
import type { ESTree } from "vite/rolldown/utils";

import { keyName } from "#/parse-source/index.ts";

import type { Finding, Gate } from "./source-gate.ts";

/** @hime5 plover.expired-flags.define-flag */
const DEFINE_FLAG = "defineFlag";

/** @hime5 plover.expired-flags.expires-on */
const EXPIRES_ON = "expiresOn";

const expiryOf = (node: ESTree.CallExpression): Option.Option<string> => {
  const [options] = node.arguments;
  if (
    node.callee.type !== "Identifier" ||
    node.callee.name !== DEFINE_FLAG ||
    !Predicate.hasProperty(options, "type") ||
    options.type !== "ObjectExpression"
  ) {
    return Option.none();
  }
  return pipe(
    options.properties,
    Arr.findFirst(
      (property) =>
        property.type === "Property" && Option.contains(keyName(property.key), EXPIRES_ON),
    ),
    Option.flatMap((property) => {
      if (property.type === "Property" && property.value.type === "Literal") {
        return Option.liftPredicate(property.value.value, Predicate.isString);
      }
      return Option.none();
    }),
  );
};

/** @hime5 plover.expired-flags.two-digits */
const TWO_DIGITS = 2;

const isoDayOf = (date: string): string =>
  pipe(date, Str.split("-"), Arr.map(Str.padStart(TWO_DIGITS, "0")), Arr.join("-"));

/** @internal */
export const expiredFlagFindings =
  (today: string) =>
  (program: ESTree.Program): readonly Finding[] => {
    const found: Finding[] = [];
    new Visitor({
      CallExpression: (node): void => {
        const expiry = expiryOf(node);
        if (Option.isSome(expiry) && isoDayOf(expiry.value) < today) {
          found.push({
            invariantId: "plover/expired-flag",
            at: node.start,
            problem: `This flag expired on ${expiry.value}, so one of its branches is now dead code that nobody tests.`,
            fix: "Keep the branch the flag settled on, delete the other one and the flag.",
          });
        }
      },
    }).visit(program);
    return found;
  };

/** @internal */
export const expiredFlagGate = (): Gate => ({
  name: "plover:expired-flags",
  contract: "Every feature flag and the code it guards is removed by its expiresOn date.",
  reach: "app",
  servers: true,
  findings: expiredFlagFindings(DateTime.formatIsoDateUtc(DateTime.nowUnsafe())),
});
