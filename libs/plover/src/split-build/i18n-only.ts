import { Array as Arr, Option, Predicate, pipe } from "effect";
import { Visitor } from "vite/rolldown/utils";
import type { ESTree } from "vite/rolldown/utils";

import type { Finding, Gate } from "./source-gate.ts";

/** @hime5 plover.i18n-only.labels */
const LABELS: ReadonlySet<string> = new Set([
  "aria-label",
  "aria-description",
  "aria-placeholder",
  "aria-roledescription",
  "aria-valuetext",
  "alt",
  "title",
  "placeholder",
  "label",
]);

/** @hime5 plover.i18n-only.formatted */
const FORMATTED: ReadonlySet<string> = new Set([
  "toLocaleString",
  "toLocaleDateString",
  "toLocaleTimeString",
  "toDateString",
  "toTimeString",
  "toUTCString",
]);

/** @hime5 plover.i18n-only.cut */
const CUT: ReadonlySet<string> = new Set(["substring", "substr"]);

/** @hime5 plover.i18n-only.translators */
const TRANSLATORS: ReadonlySet<string> = new Set([
  "formatMoney",
  "formatDateTime",
  "formatNumber",
  "formatRelative",
  "formatList",
  "truncateGraphemes",
  "verbatim",
]);

/** @hime5 plover.i18n-only.catalog-methods */
const CATALOG_METHODS: ReadonlySet<string> = new Set(["text", "pseudo"]);

/** @hime5 plover.i18n-only.builder */
const BUILDER = "html";

/** @hime5 plover.i18n-only.builder-tools */
const BUILDER_TOOLS: ReadonlySet<string> = new Set(["id", "el", "isRunning", "lazy"]);

/** @hime5 plover.i18n-only.letter */
const LETTER = /\p{L}/u;

const nameOf = (node: ESTree.Node): Option.Option<string> => {
  if (node.type === "Identifier") {
    return Option.some(node.name);
  }
  return Option.none();
};

const methodOf = (call: ESTree.CallExpression): Option.Option<string> => {
  if (call.callee.type === "MemberExpression" && !call.callee.computed) {
    return nameOf(call.callee.property);
  }
  return Option.none();
};

const receiverOf = (call: ESTree.CallExpression): Option.Option<string> => {
  if (call.callee.type === "MemberExpression") {
    return nameOf(call.callee.object);
  }
  return Option.none();
};

const branchesOf = (node: ESTree.Node): readonly (ESTree.Node | null)[] => {
  if (node.type === "LogicalExpression") {
    return [node.right];
  }
  if (node.type === "ConditionalExpression") {
    return [node.consequent, node.alternate];
  }
  if (node.type === "ArrayExpression") {
    return node.elements;
  }
  return [];
};

const leafTexts = (node: ESTree.Node): readonly ESTree.Node[] => {
  if (node.type === "Literal") {
    return Arr.filter([node], () => Predicate.isString(node.value) && LETTER.test(node.value));
  }
  if (node.type === "TemplateLiteral") {
    return [node];
  }
  if (node.type === "CallExpression") {
    return Arr.filter([node], () => Option.contains(nameOf(node.callee), "String"));
  }
  return [];
};

const rawTexts = (node: ESTree.Node | null): readonly ESTree.Node[] =>
  pipe(
    Option.fromNullOr(node),
    Option.match({
      onNone: () => [],
      onSome: (found) => [...leafTexts(found), ...pipe(branchesOf(found), Arr.flatMap(rawTexts))],
    }),
  );

const isTranslation = (node: ESTree.Node): boolean => {
  if (node.type !== "CallExpression") {
    return false;
  }
  const called = pipe(
    nameOf(node.callee),
    Option.exists((name) => TRANSLATORS.has(name)),
  );
  return (
    called ||
    pipe(
      methodOf(node),
      Option.exists((name) => CATALOG_METHODS.has(name)),
    )
  );
};

const rawText = (node: ESTree.Node): Finding => ({
  invariantId: "plover/i18n-only/raw-text",
  at: node.start,
  problem: "This UI text is a raw string, so it cannot be translated.",
  fix: 'Add it to the app\'s defineMessages catalog and show messages.text("key").',
});

const argumentsOf = (call: ESTree.CallExpression): readonly ESTree.Node[] =>
  pipe(
    call.arguments,
    Arr.filter((argument): argument is ESTree.Expression => argument.type !== "SpreadElement"),
  );

const labelled = (call: ESTree.CallExpression): readonly Finding[] => {
  const [name, value] = argumentsOf(call);
  const isLabel =
    Predicate.isNotUndefined(name) &&
    name.type === "Literal" &&
    Predicate.isString(name.value) &&
    LABELS.has(name.value);
  if (!isLabel || Predicate.isUndefined(value)) {
    return [];
  }
  return pipe(rawTexts(value), Arr.map(rawText));
};

const childTexts = (call: ESTree.CallExpression): readonly Finding[] =>
  pipe(argumentsOf(call), Arr.flatMap(rawTexts), Arr.map(rawText));

const formatFindings = (call: ESTree.CallExpression, method: string): readonly Finding[] => {
  if (FORMATTED.has(method)) {
    return [
      {
        invariantId: "plover/i18n-only/date-format",
        at: call.start,
        problem: `${method} formats outside the app's locale and time zone.`,
        fix: "Use formatDateTime, formatNumber or formatMoney from @masseater.dev/plover.",
      },
    ];
  }
  if (CUT.has(method)) {
    return [
      {
        invariantId: "plover/i18n-only/cut-text",
        at: call.start,
        problem: `${method} cuts text by UTF-16 units and can split a character.`,
        fix: "Use truncateGraphemes from @masseater.dev/plover.",
      },
    ];
  }
  return [];
};

const methodFindings = (call: ESTree.CallExpression, method: string): readonly Finding[] => {
  const shorthand = Option.contains(receiverOf(call), BUILDER) && !BUILDER_TOOLS.has(method);
  if (method === "children" || shorthand) {
    return childTexts(call);
  }
  if (method === "attr") {
    return labelled(call);
  }
  return formatFindings(call, method);
};

const callFindings = (call: ESTree.CallExpression): readonly Finding[] =>
  pipe(
    methodOf(call),
    Option.match({ onNone: () => [], onSome: (method) => methodFindings(call, method) }),
  );

const joined = (at: number): Finding => ({
  invariantId: "plover/i18n-only/joined-text",
  at,
  problem:
    "This joins a translated text with other text, which breaks word order in other languages.",
  fix: "Give the message a placeholder, such as {$name}, and pass the value to messages.text.",
});

/** @internal */
export const i18nFindings = (program: ESTree.Program): readonly Finding[] => {
  const found: Finding[] = [];
  new Visitor({
    CallExpression: (node): void => {
      found.push(...callFindings(node));
    },
    BinaryExpression: (node): void => {
      if (node.operator === "+" && (isTranslation(node.left) || isTranslation(node.right))) {
        found.push(joined(node.start));
      }
    },
    TemplateLiteral: (node): void => {
      if (pipe(node.expressions, Arr.some(isTranslation))) {
        found.push(joined(node.start));
      }
    },
  }).visit(program);
  return found;
};

/**
 * @hime5 plover.i18n-only.i18n-gate
 * @internal
 */
export const i18nGate: Gate = {
  name: "plover:i18n-only",
  contract:
    "Every text a page shows comes from the app's defineMessages catalog, a format function or verbatim.",
  reach: "app",
  findings: i18nFindings,
};
