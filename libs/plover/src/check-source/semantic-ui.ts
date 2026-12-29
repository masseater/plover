import { Array as Arr, Option, pipe } from "effect";
import { Visitor } from "vite/rolldown/utils";
import type { ESTree } from "vite/rolldown/utils";

import { keyName as nameOf } from "#/parse-source/index.ts";

import type { Finding, Gate } from "./source-gate.ts";

/** @hime5 plover.semantic-ui.operations */
const OPERATIONS: ReadonlySet<string> = new Set([
  "click",
  "dblclick",
  "pointerdown",
  "pointerup",
  "mousedown",
  "mouseup",
  "keydown",
  "keyup",
  "keypress",
]);

/** @hime5 plover.semantic-ui.controls */
const CONTROLS: ReadonlySet<string> = new Set(["input", "textarea", "select", "summary"]);

/** @hime5 plover.semantic-ui.builder */
const BUILDER = "html";

/** @hime5 plover.semantic-ui.entry */
const ENTRY = "@r_masseater/plover/ui";

const tagOf = (node: ESTree.Node): Option.Option<string> => {
  if (node.type === "MemberExpression" && !node.computed) {
    if (node.object.type === "Identifier" && node.object.name === BUILDER) {
      return nameOf(node.property);
    }
    return tagOf(node.object);
  }
  if (node.type === "CallExpression") {
    return tagOf(node.callee);
  }
  return Option.none();
};

const operationOf = (call: ESTree.CallExpression): Option.Option<string> => {
  const { callee } = call;
  if (callee.type !== "MemberExpression" || callee.computed) {
    return Option.none();
  }
  return pipe(
    nameOf(callee.property),
    Option.filter((method) => method === "on"),
    Option.flatMap(() => Arr.head(call.arguments)),
    Option.flatMap(nameOf),
    Option.filter((event) => OPERATIONS.has(event)),
  );
};

const operationFinding = (call: ESTree.CallExpression): readonly Finding[] => {
  const { callee } = call;
  if (callee.type !== "MemberExpression") {
    return [];
  }
  return pipe(
    Option.all([operationOf(call), tagOf(callee.object)]),
    Option.filter(([, tag]) => !CONTROLS.has(tag)),
    Option.map(([event, tag]): Finding => ({
      invariantId: "plover/semantic-ui/operation",
      at: call.start,
      problem: `html.${tag} answers "${event}", but keyboards and assistive technology cannot reach a ${tag}.`,
      fix: `Use Button, Link, Toggle or another control from ${ENTRY}, which answers the keyboard and names its role.`,
    })),
    Option.toArray,
  );
};

/** @internal */
export const semanticFindings = (program: ESTree.Program): readonly Finding[] => {
  const found: Finding[] = [];
  new Visitor({
    CallExpression: (node): void => {
      found.push(...operationFinding(node));
    },
  }).visit(program);
  return found;
};

/**
 * @hime5 plover.semantic-ui.semantic-gate
 * @internal
 */
export const semanticGate: Gate = {
  name: "plover:semantic-ui",
  contract: "Pages are built from the generated parts, which carry their roles, names and labels.",
  reach: "workspace",
  findings: semanticFindings,
};
