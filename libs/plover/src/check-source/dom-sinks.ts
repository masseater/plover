import { Option, Predicate, String as Str, pipe } from "effect";
import { Visitor } from "vite/rolldown/utils";
import type { ESTree } from "vite/rolldown/utils";

import { keyName } from "#/parse-source/index.ts";

import type { Finding, Gate } from "./source-gate.ts";

/** @hime5 plover.dom-sinks.html-sinks */
const HTML_SINKS: ReadonlySet<string> = new Set(["innerHTML", "outerHTML", "srcdoc"]);

/** @hime5 plover.dom-sinks.html-calls */
const HTML_CALLS: ReadonlySet<string> = new Set([
  "insertAdjacentHTML",
  "createContextualFragment",
  "setHTMLUnsafe",
  "parseHTMLUnsafe",
]);

/** @hime5 plover.dom-sinks.document-calls */
const DOCUMENT_CALLS: ReadonlySet<string> = new Set(["write", "writeln"]);

/** @hime5 plover.dom-sinks.document */
const DOCUMENT = "document";

/** @hime5 plover.dom-sinks.script-protocol */
const SCRIPT_PROTOCOL = "javascript";

/** @hime5 plover.dom-sinks.fix */
const FIX =
  "Build the element with the html builder and parts of @r_masseater/plover/ui, which set text and attributes without parsing HTML.";

const propertyOf = (node: ESTree.MemberExpression): Option.Option<string> => {
  if (node.computed && node.property.type !== "Literal") {
    return Option.none();
  }
  return keyName(node.property);
};

const htmlFinding =
  (at: number) =>
  (what: string): Finding => ({
    invariantId: "plover/dom-sinks/html",
    at,
    problem: `${what} parses a string as HTML, the way a cross-site script gets in, and the page's Trusted Types policy refuses it.`,
    fix: FIX,
  });

const assignedSink = (node: ESTree.AssignmentExpression): readonly Finding[] => {
  if (node.left.type !== "MemberExpression") {
    return [];
  }
  return pipe(
    propertyOf(node.left),
    Option.filter((name) => HTML_SINKS.has(name)),
    Option.map((name) => htmlFinding(node.start)(`Assigning ${name}`)),
    Option.toArray,
  );
};

const onDocument = (callee: ESTree.MemberExpression): boolean =>
  callee.object.type === "Identifier" && callee.object.name === DOCUMENT;

const sinkCalled =
  (callee: ESTree.MemberExpression) =>
  (name: string): boolean =>
    HTML_CALLS.has(name) || (DOCUMENT_CALLS.has(name) && onDocument(callee));

const calledSink = (node: ESTree.CallExpression): readonly Finding[] => {
  const { callee } = node;
  if (callee.type !== "MemberExpression") {
    return [];
  }
  return pipe(
    propertyOf(callee),
    Option.filter(sinkCalled(callee)),
    Option.map((name) => htmlFinding(node.start)(`${name}()`)),
    Option.toArray,
  );
};

const runsScript = (text: string): boolean =>
  pipe(text, Str.trim, Str.toLowerCase, Str.startsWith(`${SCRIPT_PROTOCOL}:`));

const scriptUrl =
  (at: number) =>
  (text: Option.Option<string>): readonly Finding[] =>
    pipe(
      text,
      Option.filter(runsScript),
      Option.map((): Finding => ({
        invariantId: "plover/dom-sinks/script-url",
        at,
        problem: "A javascript: URL runs its text as script when it is followed.",
        fix: "Give the link a real address, or use a Button with a message for an action.",
      })),
      Option.toArray,
    );

const literalText = (node: { readonly value: unknown }): Option.Option<string> =>
  Option.liftPredicate(node.value, Predicate.isString);

const templateText = (node: ESTree.TemplateElement): Option.Option<string> =>
  Option.fromNullishOr(node.value.cooked);

/** @internal */
export const sinkFindings = (program: ESTree.Program): readonly Finding[] => {
  const found: Finding[] = [];
  new Visitor({
    AssignmentExpression: (node): void => {
      found.push(...assignedSink(node));
    },
    CallExpression: (node): void => {
      found.push(...calledSink(node));
    },
    Literal: (node): void => {
      found.push(...scriptUrl(node.start)(literalText(node)));
    },
    TemplateElement: (node): void => {
      found.push(...scriptUrl(node.start)(templateText(node)));
    },
  }).visit(program);
  return found;
};

/**
 * @hime5 plover.dom-sinks.dom-sink-gate
 * @internal
 */
export const domSinkGate: Gate = {
  name: "plover:dom-sinks",
  contract:
    "Code never writes HTML or script text into the DOM; pages are built from plover's UI parts.",
  reach: "workspace",
  findings: sinkFindings,
};
